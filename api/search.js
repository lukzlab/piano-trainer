// Recherche YouTube pour Piano Lab.
// La clé reste sur Vercel (variable YOUTUBE_API_KEY) : le navigateur ne la voit jamais.
// Garde-fous : appel depuis le site lui-même seulement, requête courte, réponse réduite,
// et mise en cache 24 h par Vercel pour qu'une même recherche ne coûte qu'une fois.
// L'API YouTube Data est gratuite : au-delà du quota du jour, la recherche s'arrête
// jusqu'au lendemain, rien n'est facturé.

const ENTITIES = { '&amp;': '&', '&quot;': '"', '&#39;': "'", '&lt;': '<', '&gt;': '>' };
const decode = (s) => String(s || '').replace(/&(amp|quot|#39|lt|gt);/g, (m) => ENTITIES[m]);

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  const send = (code, body, cache = 'no-store') => {
    res.setHeader('Cache-Control', cache);
    res.statusCode = code;
    res.end(JSON.stringify(body));
  };

  if (req.method !== 'GET') return send(405, { error: 'method' });
  // Un navigateur indique toujours d'où vient l'appel : on n'accepte que le site lui-même.
  if (req.headers['sec-fetch-site'] !== 'same-origin') return send(403, { error: 'origin' });

  const url = new URL(req.url, 'http://local');
  const q = (url.searchParams.get('q') || '').replace(/\s+/g, ' ').trim();
  if (q.length < 2 || q.length > 100) return send(400, { error: 'query' });

  const key = process.env.YOUTUBE_API_KEY;
  if (!key) return send(503, { error: 'nokey' });

  const api = 'https://www.googleapis.com/youtube/v3/search?' + new URLSearchParams({
    part: 'snippet',
    type: 'video',
    videoEmbeddable: 'true', // seulement les vidéos qui acceptent d'être lues dans l'appli
    maxResults: '12',
    q,
    fields: 'items(id/videoId,snippet(title,channelTitle))',
    key,
  });

  try {
    const r = await fetch(api);
    if (r.status === 403) return send(503, { error: 'quota' }, 'public, s-maxage=600');
    if (!r.ok) return send(502, { error: 'youtube' });
    const data = await r.json();
    const items = (data.items || [])
      .filter((it) => it.id && /^[\w-]{11}$/.test(it.id.videoId))
      .map((it) => ({ id: it.id.videoId, title: decode(it.snippet.title), channel: decode(it.snippet.channelTitle) }));
    return send(200, { items }, 'public, s-maxage=86400, stale-while-revalidate=604800');
  } catch {
    return send(502, { error: 'youtube' });
  }
}
