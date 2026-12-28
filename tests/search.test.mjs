import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/search.js';

// Faux objets requête / réponse, comme les fournit Vercel.
async function call(url, { site = 'same-origin', method = 'GET', key = 'k', yt } = {}) {
  const calls = [];
  globalThis.fetch = async (u) => { calls.push(u); return yt ? yt(u) : { ok: true, status: 200, json: async () => ({ items: [] }) }; };
  if (key) process.env.YOUTUBE_API_KEY = key; else delete process.env.YOUTUBE_API_KEY;
  const res = { headers: {}, statusCode: 200, setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, end(b) { this.body = b; } };
  await handler({ method, url, headers: site ? { 'sec-fetch-site': site } : {} }, res);
  return { status: res.statusCode, body: JSON.parse(res.body), cache: res.headers['cache-control'], calls };
}

test('refuse les appels qui ne viennent pas du site', async () => {
  assert.equal((await call('/api/search?q=let it be', { site: 'cross-site' })).status, 403);
  assert.equal((await call('/api/search?q=let it be', { site: null })).status, 403);
  assert.equal((await call('/api/search?q=let it be', { method: 'POST' })).status, 405);
});

test('refuse les requêtes vides ou trop longues, sans appeler YouTube', async () => {
  for (const q of ['', 'a', 'x'.repeat(101)]) {
    const r = await call('/api/search?q=' + q);
    assert.equal(r.status, 400);
    assert.equal(r.calls.length, 0);
  }
});

test('sans clé : indisponible, sans appeler YouTube', async () => {
  const r = await call('/api/search?q=let it be', { key: null });
  assert.deepEqual([r.status, r.body.error, r.calls.length], [503, 'nokey', 0]);
});

test('renvoie des résultats réduits, titres décodés, mis en cache', async () => {
  const r = await call('/api/search?q=' + encodeURIComponent('  let   it be  '), {
    yt: () => ({ ok: true, status: 200, json: async () => ({ items: [
      { id: { videoId: 'QDYfEBY9NM4' }, snippet: { title: 'Let It Be &#39;Piano&#39; &amp; Chords', channelTitle: 'A &quot;B&quot;' } },
      { id: { channelId: 'UCxxx' }, snippet: { title: 'une chaîne', channelTitle: 'x' } },
    ] }) }),
  });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.items, [{ id: 'QDYfEBY9NM4', title: "Let It Be 'Piano' & Chords", channel: 'A "B"' }]);
  assert.match(r.cache, /s-maxage=86400/);
  const u = new URL(r.calls[0]);
  assert.equal(u.searchParams.get('q'), 'let it be');
  assert.equal(u.searchParams.get('videoEmbeddable'), 'true');
});

test('quota atteint : message clair, pas d’erreur brute', async () => {
  const r = await call('/api/search?q=let it be', { yt: () => ({ ok: false, status: 403, json: async () => ({}) }) });
  assert.deepEqual([r.status, r.body.error], [503, 'quota']);
});
