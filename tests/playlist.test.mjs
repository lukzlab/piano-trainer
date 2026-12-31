import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/playlist.js';
import { parsePlaylistId } from '../js/youtube.js';

async function call(url, { site = 'same-origin', key = 'k', yt } = {}) {
  const calls = [];
  globalThis.fetch = async (u) => { calls.push(u); return yt(u, calls.length); };
  if (key) process.env.YOUTUBE_API_KEY = key; else delete process.env.YOUTUBE_API_KEY;
  const res = { headers: {}, statusCode: 200, setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, end(b) { this.body = b; } };
  await handler({ method: 'GET', url, headers: site ? { 'sec-fetch-site': site } : {} }, res);
  return { status: res.statusCode, body: JSON.parse(res.body), calls };
}
const ok = (data) => ({ ok: true, status: 200, json: async () => data });
const item = (id, title, ch = 'Chaîne') => ({ snippet: { title, videoOwnerChannelTitle: ch, resourceId: { videoId: id } } });

test('playlist : garde-fous', async () => {
  const yt = () => ok({ items: [] });
  assert.equal((await call('/api/playlist?list=PL1234567890', { site: 'cross-site', yt })).status, 403);
  assert.equal((await call('/api/playlist?list=a b', { yt })).status, 400);
  assert.equal((await call('/api/playlist?list=PL1234567890', { key: null, yt })).status, 503);
});

test('playlist : pages, vidéos supprimées sautées, privée signalée', async () => {
  const r = await call('/api/playlist?list=PL1234567890', {
    yt: (u, n) => (n === 1
      ? ok({ nextPageToken: 'P2', items: [item('aaaaaaaaaaa', 'Let It Be &amp; co'), { snippet: { title: 'Deleted video', resourceId: { videoId: 'bbbbbbbbbbb' } } }] })
      : ok({ items: [item('ccccccccccc', 'Bruno')] })),
  });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.items.map((x) => x.id), ['aaaaaaaaaaa', 'ccccccccccc']);
  assert.equal(r.body.items[0].title, 'Let It Be & co');
  assert.match(r.calls[1], /pageToken=P2/);
  assert.equal((await call('/api/playlist?list=PL1234567890', { yt: () => ({ ok: false, status: 404 }) })).body.error, 'private');
});

test('lien de playlist reconnu', () => {
  assert.equal(parsePlaylistId('https://youtube.com/playlist?list=PLabcdefghij12&si=xyz'), 'PLabcdefghij12');
  assert.equal(parsePlaylistId('https://www.youtube.com/watch?v=aaaaaaaaaaa&list=PLabcdefghij12'), null); // une vidéo d'abord
  assert.equal(parsePlaylistId('let it be'), null);
});
