// Synchronisation de Piano Lab entre appareils.
//
// Chaque utilisateur a un code personnel (16 caractères tirés au hasard sur son appareil).
// Le serveur ne garde la sauvegarde que sous une empreinte de ce code : sans le code, impossible
// de la retrouver ni de la lire. Aucun compte, aucune donnée personnelle.
//
// Stockage : Upstash Redis (offre gratuite), relié au projet depuis Vercel → Storage.
// Vercel fournit alors KV_REST_API_URL et KV_REST_API_TOKEN (ou UPSTASH_REDIS_REST_URL / _TOKEN).
// Tant qu'il n'est pas relié, l'appli affiche que la synchronisation n'est pas encore activée.

import { createHash } from 'node:crypto';

const CODE = /^[a-z2-9]{4}(-[a-z2-9]{4}){3}$/;
const MAX = 900_000; // octets : bien au-delà d'une sauvegarde normale, sous la limite d'Upstash

async function body(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  let s = '';
  for await (const chunk of req) { s += chunk; if (s.length > MAX + 2000) throw new Error('size'); }
  return JSON.parse(s || '{}');
}

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  const send = (code, obj) => { res.statusCode = code; res.end(JSON.stringify(obj)); };

  if (req.method !== 'POST') return send(405, { error: 'method' });
  // Seulement depuis l'appli elle-même.
  if (req.headers['sec-fetch-site'] !== 'same-origin') return send(403, { error: 'origin' });

  // Vercel peut préfixer les noms (ex. PIANO_LAB_KV_REST_API_URL) : on cherche par la fin du nom.
  const env = (suffixes) => {
    for (const sfx of suffixes) {
      const k = Object.keys(process.env).find((n) => n === sfx || n.endsWith('_' + sfx));
      if (k && process.env[k]) return process.env[k];
    }
    return null;
  };
  const url = env(['KV_REST_API_URL', 'UPSTASH_REDIS_REST_URL']);
  const token = env(['KV_REST_API_TOKEN', 'UPSTASH_REDIS_REST_TOKEN']);
  if (!url || !token) return send(503, { error: 'nostore' });

  let b;
  try { b = await body(req); } catch (e) { return send(400, { error: 'body' }); }
  const code = String(b.code || '');
  if (!CODE.test(code)) return send(400, { error: 'code' });
  const key = 'pianolab:' + createHash('sha256').update('pianolab|' + code).digest('hex');

  const redis = async (cmd) => {
    const r = await fetch(url, { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(cmd) });
    if (!r.ok) throw new Error('store ' + r.status);
    return (await r.json()).result;
  };

  try {
    if (b.op === 'get') {
      const v = await redis(['GET', key]);
      return send(200, { data: v ? JSON.parse(v) : null });
    }
    if (b.op === 'put') {
      const v = JSON.stringify(b.data);
      if (!b.data || typeof b.data !== 'object' || !Array.isArray(b.data.songs)) return send(400, { error: 'data' });
      if (v.length > MAX) return send(413, { error: 'size' });
      // Gardée un an après la dernière synchro.
      await redis(['SET', key, v, 'EX', String(365 * 86400)]);
      return send(200, { ok: true, at: new Date().toISOString() });
    }
    return send(400, { error: 'op' });
  } catch (e) {
    return send(502, { error: 'store' });
  }
}
