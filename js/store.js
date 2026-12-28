// Sauvegarde locale (dans le navigateur de la tablette) + export/import d'un fichier de sauvegarde.

const KEY = 'pianolab.v2';

const empty = () => ({ songs: [], settings: { fr: false, pedal: 'lm', level: 0 } });

let data = load();

function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && Array.isArray(d.songs)) return { ...empty(), ...d, settings: { ...empty().settings, ...d.settings } };
  } catch (e) { /* données illisibles : on repart à vide */ }
  return empty();
}

export const save = () => localStorage.setItem(KEY, JSON.stringify(data));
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

export function removeSong(id) { data.songs = data.songs.filter((s) => s.id !== id); save(); }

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
  const ids = new Set(d.songs.map((s) => s.id));
  data.songs = [...d.songs, ...data.songs.filter((s) => !ids.has(s.id))];
  // séances et parcours : on garde le meilleur des deux
  for (const h of d.history || []) if (!history().some((x) => x.day === h.day)) history().push(h);
  for (const [id, e] of Object.entries(d.challenges || {})) challenges()[id] = { ...e, ...challenges()[id] };
  for (const [id, e] of Object.entries(d.path || {})) {
    const cur = pathProgress()[id];
    if (!cur || (e.sessions || 0) > (cur.sessions || 0)) pathProgress()[id] = { ...e, validated: e.validated || !!cur?.validated };
  }
  save();
  return d.songs.length;
}
