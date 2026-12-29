// Synchronisation entre appareils, par code personnel (voir api/sync.js).
// Principe : récupérer la sauvegarde du serveur, la fusionner avec celle de l'appareil, renvoyer le tout.
// La fusion ne perd jamais un progrès : faire deux fois la même synchro ne change rien.

import * as store from './store.js';
import { forSync } from './merge.js';

const LS = 'pianolab.sync'; // {code, at} : propre à l'appareil, jamais dans la sauvegarde
const ALPHA = 'abcdefghjkmnpqrstuvwxyz23456789'; // sans 0/o, 1/l/i : pas de confusion en le recopiant

let state = read();
let timer = null, busy = null;
const listeners = [];
export const onChange = (fn) => listeners.push(fn);
const emit = () => listeners.forEach((fn) => fn(state));

function read() {
  try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch (e) { return {}; }
}
function write(patch) {
  state = { ...state, ...patch };
  localStorage.setItem(LS, JSON.stringify(state));
  emit();
}

export const status = () => state;

export function newCode() {
  const r = crypto.getRandomValues(new Uint8Array(16));
  const s = [...r].map((x) => ALPHA[x % ALPHA.length]).join('');
  return s.match(/.{4}/g).join('-');
}

/** Accepte le code tel qu'il est tapé : majuscules, espaces, sans tirets… */
export function cleanCode(input) {
  const s = String(input || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (s.length !== 16 || [...s].some((c) => !ALPHA.includes(c))) return null;
  return s.match(/.{4}/g).join('-');
}

async function call(op, data) {
  const r = await fetch('/api/sync', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: state.code, op, data }),
  });
  const j = await r.json().catch(() => ({}));
  if (r.status === 503) throw Object.assign(new Error('La synchronisation n’est pas encore activée sur le serveur.'), { off: true });
  if (!r.ok) throw new Error('Synchronisation impossible pour l’instant (' + (j.error || r.status) + ').');
  return j;
}

/** Récupère, fusionne, renvoie. onMerged est appelé si l'autre appareil a apporté du nouveau. */
export function syncNow(onMerged) {
  if (!state.code) return Promise.resolve(false);
  if (busy) return busy;
  busy = (async () => {
    write({ running: true });
    try {
      const { data } = await call('get');
      const changed = data ? store.merge(data) : false;
      await call('put', forSync(store.raw()));
      write({ at: new Date().toISOString(), error: null, off: false, running: false });
      if (changed && onMerged) onMerged();
      return changed;
    } catch (e) {
      write({ error: navigator.onLine === false ? 'Pas de connexion : la synchro se fera plus tard.' : e.message, off: !!e.off, running: false });
      return false;
    } finally { busy = null; }
  })();
  return busy;
}

/** Démarre la synchro automatique : à l'ouverture, peu après chaque changement, et en quittant l'appli. */
export function start(onMerged) {
  store.onSave(() => {
    if (!state.code) return;
    clearTimeout(timer);
    timer = setTimeout(() => syncNow(onMerged), 8000);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && state.code) { clearTimeout(timer); syncNow(onMerged); }
    if (document.visibilityState === 'visible' && state.code) syncNow(onMerged);
  });
  window.addEventListener('online', () => state.code && syncNow(onMerged));
  if (state.code) syncNow(onMerged);
}

/** Crée un code pour cet appareil et envoie sa sauvegarde. */
export async function create(onMerged) {
  write({ code: newCode(), at: null, error: null });
  await syncNow(onMerged);
  return state;
}

/** Relie cet appareil à un code existant : sa progression rejoint celle déjà enregistrée. */
export async function join(input, onMerged) {
  const code = cleanCode(input);
  if (!code) throw new Error('Ce code ne ressemble pas à un code Piano Lab (16 lettres et chiffres).');
  // Un code mal recopié ne doit pas créer une sauvegarde vide à côté de la vraie.
  const prev = state;
  state = { ...state, code };
  let found;
  try { found = (await call('get')).data; } catch (e) { state = prev; throw e; }
  if (!found) { state = prev; throw new Error('Aucune progression enregistrée avec ce code. Vérifie-le sur l’autre appareil.'); }
  write({ code, at: null, error: null });
  await syncNow(onMerged);
  return state;
}

export function forget() {
  localStorage.removeItem(LS);
  state = {};
  emit();
}
