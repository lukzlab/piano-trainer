// Les vidéos d'une playlist YouTube (publique ou non répertoriée), pour Piano Lab.
// Même garde-fous que la recherche : clé côté Vercel, appel depuis le site seulement,
// réponse réduite. Une page de 50 vidéos coûte 1 unité de quota (une recherche en coûte 100).
// Mise en cache 10 minutes : une vidéo ajoutée à la playlist apparaît vite.

const ENTITIES = { '&amp;': '&', '&quot;': '"', '&#39;': "'", '&lt;': '<', '&gt;': '>' };
const decode = (s) => String(s || '').replace(/&(amp|quot|#39|lt|gt);/g, (m) => ENTITIES[m]);
const MAX_PAGES = 4; // 200 vidéos au plus

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  const send = (code, body, cache = 'no-store') => {
    res.setHeader('Cache-Control', cache);
    res.statusCode = code;
    res.end(JSON.stringify(body));
  };

  if (req.method !== 'GET') return send(405, { error: 'method' });
  if (req.headers['sec-fetch-site'] !== 'same-origin') return send(403, { error: 'origin' });

  const url = new URL(req.url, 'http://local');
  const list = url.searchParams.get('list') || '';
  if (!/^[\w-]{10,64}$/.test(list)) return send(400, { error: 'list' });

  const key = process.env.YOUTUBE_API_KEY;
  if (!key) return send(503, { error: 'nokey' });

  const items = [];
  let pageToken = '';
  try {
    for (let page = 0; page < MAX_PAGES; page++) {
      const api = 'https://www.googleapis.com/youtube/v3/playlistItems?' + new URLSearchParams({
        part: 'snippet',
        playlistId: list,
        maxResults: '50',
        fields: 'nextPageToken,items(snippet(title,videoOwnerChannelTitle,resourceId/videoId))',
        key,
        ...(pageToken ? { pageToken } : {}),
      });
      const r = await fetch(api);
      if (r.status === 404) return send(404, { error: 'private' }, 'public, s-maxage=60');
      if (r.status === 403) {
        const why = await r.json().catch(() => ({}));
        const reason = why?.error?.errors?.[0]?.reason || '';
        return reason === 'playlistItemsNotAccessible'
          ? send(404, { error: 'private' }, 'public, s-maxage=60')
          : send(503, { error: 'quota' }, 'public, s-maxage=600');
      }
      if (!r.ok) return send(502, { error: 'youtube' });
      const data = await r.json();
      for (const it of data.items || []) {
        const id = it.snippet?.resourceId?.videoId;
        // Les vidéos supprimées ou privées restent dans la playlist, sans chaîne : on les saute.
        if (!id || !/^[\w-]{11}$/.test(id) || !it.snippet.videoOwnerChannelTitle) continue;
        items.push({ id, title: decode(it.snippet.title), channel: decode(it.snippet.videoOwnerChannelTitle) });
      }
      pageToken = data.nextPageToken;
      if (!pageToken) break;
    }
    return send(200, { items }, 'public, s-maxage=600, stale-while-revalidate=86400');
  } catch {
    return send(502, { error: 'youtube' });
  }
}
