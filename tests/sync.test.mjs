import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/sync.js';

// Faux Upstash : une Map derrière fetch.
const db = new Map();
globalThis.fetch = async (url, opts) => {
  const [cmd, key, val] = JSON.parse(opts.body);
  assert.equal(opts.headers.Authorization, 'Bearer tok');
  const result = cmd === 'GET' ? db.get(key) ?? null : (db.set(key, val), 'OK');
  return { ok: true, json: async () => ({ result }) };
};

function call(body, { method = 'POST', site = 'same-origin' } = {}) {
  return new Promise((resolve) => {
    const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(s) { resolve({ status: this.statusCode, body: JSON.parse(s) }); } };
    handler({ method, headers: { 'sec-fetch-site': site }, body }, res);
  });
}

const CODE = 'abcd-efgh-jkmn-pq23';

test('Synchro : désactivée tant que le stockage n’est pas relié', async () => {
  delete process.env.KV_REST_API_URL;
  const r = await call({ code: CODE, op: 'get' });
  assert.equal(r.status, 503);
  assert.equal(r.body.error, 'nostore');
});

test('Synchro : enregistrer puis relire, sous une empreinte du code', async () => {
  process.env.KV_REST_API_URL = 'https://fake.upstash.io';
  process.env.KV_REST_API_TOKEN = 'tok';
  assert.deepEqual((await call({ code: CODE, op: 'get' })).body, { data: null });
  const put = await call({ code: CODE, op: 'put', data: { songs: [{ id: 'x' }], path: {} } });
  assert.equal(put.status, 200);
  const got = await call({ code: CODE, op: 'get' });
  assert.deepEqual(got.body.data.songs, [{ id: 'x' }]);
  // le code lui-même n'apparaît jamais dans le stockage
  assert.ok([...db.keys()].every((k) => !k.includes(CODE)));
  // un autre code ne voit rien
  assert.equal((await call({ code: 'zzzz-zzzz-zzzz-zzzz', op: 'get' })).body.data, null);
});

test('Synchro : refus des appels douteux', async () => {
  assert.equal((await call({ code: CODE, op: 'get' }, { site: 'cross-site' })).status, 403);
  assert.equal((await call({ code: CODE, op: 'get' }, { method: 'GET' })).status, 405);
  assert.equal((await call({ code: 'abc', op: 'get' })).status, 400);
  assert.equal((await call({ code: CODE, op: 'put', data: { nope: 1 } })).status, 400);
  assert.equal((await call({ code: CODE, op: 'put', data: { songs: [], big: 'x'.repeat(950000) } })).status, 413);
});
