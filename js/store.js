// Sauvegarde locale (dans le navigateur de la tablette) + export/import d'un fichier de sauvegarde.
// La synchronisation entre appareils (sync.js) s'appuie sur mergeData et sur onSave.
import { mergeData } from './merge.js';
import { emptyStats, record } from './game.js';

const KEY = 'pianolab.v2';

const empty = () => ({ songs: [], settings: { fr: false, pedal: 'lm', level: 0, goal: 100, sfx: true } });

// Identifiant de cet appareil (jamais synchronisé) : chaque appareil tient ses propres compteurs.
export const deviceId = (() => {
  try {
    let id = localStorage.getItem('pianolab.device');
    if (!id) { id = Math.random().toString(36).slice(2, 10); localStorage.setItem('pianolab.device', id); }
    return id;
  } catch (e) { return 'local'; }
})();

const listeners = [];
/** Prévient (la synchronisation) à chaque enregistrement. */
export const onSave = (fn) => listeners.push(fn);

let data = load();

function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && Array.isArray(d.songs)) return { ...empty(), ...d, settings: { ...empty().settings, ...d.settings } };
  } catch (e) { /* données illisibles : on repart à vide */ }
  return empty();
}

export function save() {
  localStorage.setItem(KEY, JSON.stringify(data));
  listeners.forEach((fn) => fn());
}
export const raw = () => data;
/** Ajoute ce qui vient d'ailleurs (autre appareil, fichier) ; renvoie true si quelque chose a changé. */
export function merge(other) {
  const before = JSON.stringify(data);
  mergeData(data, other);
  const changed = JSON.stringify(data) !== before;
  if (changed) localStorage.setItem(KEY, JSON.stringify(data));
  return changed;
}

/** Compteurs du jeu, par appareil. */
export const allStats = () => (data.stats ||= {});
export function award(day, entry) {
  const st = (allStats()[deviceId] ||= emptyStats());
  record(st, day, entry);
  save();
}
export const settings = () => data.settings;
export const songs = () => data.songs;
export const getSong = (id) => data.songs.find((s) => s.id === id);

/** Séances et défis faits, jour par jour : [{day, full, drills: {id: {ok, of, first}}}]. */
export const history = () => (data.history ||= []);
export function logDrills(day, drills, full) {
  const h = history();
  let e = h.find((x) => x.day === day);
  if (!e) { e = { day, full: false, drills: {} }; h.push(e); }
  Object.assign(e.drills, drills);
  e.full = e.full || full;
  save();
}

/** Défis morceaux réussis : {morceau: {synth: true, video: true}}. */
export const challenges = () => (data.challenges ||= {});

/** Records des chronos : {étape: meilleur nombre de réussites en 60 s}. Renvoie l'ancien record. */
export function chronoBest(id, n) {
  const c = (data.chrono ||= {});
  const prev = c[id] || 0;
  if (n > prev) { c[id] = n; save(); }
  return prev;
}
export const chronos = () => data.chrono || {};

/** Avancement du parcours : {étape: {sessions, best, validated}}. */
export const pathProgress = () => (data.path ||= {});
export function logStep(id, first, rounds, pass) {
  const p = pathProgress();
  const e = (p[id] ||= { sessions: 0, best: 0, validated: false });
  e.sessions++;
  e.best = Math.max(e.best, Math.round((100 * first) / rounds));
  e.validated = e.validated || pass;
  save();
  return e;
}

export function addSong({ title, videoId = null, key = null, example = null, sections = null, free = false }) {
  const song = {
    id: Date.now().toString(36),
    title: title || 'Nouveau morceau',
    videoId, // null : pas encore de vidéo (exemple)
    key, // null = tonalité devinée à partir des accords
    sections: sections ? JSON.parse(JSON.stringify(sections)) : [{ name: 'Couplet', chords: [] }],
    created: new Date().toISOString(),
    updated: new Date().toISOString(),
  };
  if (example) song.example = example;
  if (free) song.free = true; // exploration libre, sans vidéo au départ
  data.songs.unshift(song);
  save();
  return song;
}

export function touch(song) { song.updated = new Date().toISOString(); save(); }

export function removeSong(id) {
  data.songs = data.songs.filter((s) => s.id !== id);
  (data.deleted ||= {})[id] = new Date().toISOString(); // pour qu'il ne revienne pas d'un autre appareil
  save();
}

export function exportFile() {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'piano-lab-sauvegarde-' + new Date().toISOString().slice(0, 10) + '.json';
  a.click();
  URL.revokeObjectURL(a.href);
}

/** Fusionne une sauvegarde : les morceaux déjà présents (même id) sont remplacés. */
export async function importFile(file) {
  const d = JSON.parse(await file.text());
  if (!d || !Array.isArray(d.songs)) throw new Error('Ce fichier n’est pas une sauvegarde Piano Lab.');
  mergeData(data, d);
  save();
  return d.songs.length;
}
