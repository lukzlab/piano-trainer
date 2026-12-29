// Les défis de la séance du jour : la logique seule (tirage, vérification, suivi),
// sans navigateur, pour être testée avec `node --test tests/`.
import { pc, analyze, guessKeys } from './theory.js';
import { voice, matches } from './jazz.js';

export const DRILLS = [
  {
    id: 'tension', title: 'Résous la tension', skill: 'Enchaîner', rounds: 5,
    intro: 'L’appli joue un accord de tension (la dominante) et allume ses touches. Joue l’accord où il veut se poser : l’accord de la tonalité affichée (la maison). Bonus : bouge chaque doigt le moins possible.',
  },
  {
    id: 'tour', title: 'Le tour des 12', skill: 'Transposer', rounds: 2,
    intro: 'Joue la suite d’accords affichée, dans l’ordre, dans une nouvelle tonalité. Sous chaque accord, son degré : pense « I, puis V… » plutôt qu’aux touches.',
  },
  {
    id: 'mystere', title: 'Degré mystère', skill: 'Entendre', rounds: 5,
    intro: 'L’appli joue l’accord de la tonalité (la maison), puis un accord mystère. Retrouve l’accord mystère au clavier : cherche d’abord sa note la plus grave, puis s’il est majeur ou mineur.',
  },
];
export const drillById = (id) => DRILLS.find((d) => d.id === id);

const pick = (arr, rng) => arr[Math.floor(rng() * arr.length)];
const randomKey = (rng, minorShare = 0.5) => ({ tonic: Math.floor(rng() * 12), mode: rng() < minorShare ? 'minor' : 'major' });
const tonicChord = (key) => ({ root: key.tonic, quality: key.mode === 'minor' ? 'm' : 'maj', bass: key.tonic });

// ───────────────────────────────────────── 1. Résous la tension

// Les habits de la dominante (décalages depuis la tonique) : ceux qu'on a croisés dans Bruno.
const DOMINANT_FORMS = [
  { label: 'V7, en entier', root: 7, quality: '7', bass: 7 },
  { label: 'V7 sans sa fondamentale', root: 11, quality: 'dim', bass: 5 },
  { label: 'V7♭9 sans sa fondamentale', root: 11, quality: 'dim7', bass: 5 },
  { label: 'V7, tierce à la basse', root: 7, quality: '7', bass: 11 },
];

/** Une dominante à résoudre, dans une tonalité tirée au hasard. */
export function tensionRound(rng = Math.random) {
  const key = randomKey(rng);
  const f = pick(DOMINANT_FORMS, rng);
  const dom = { root: pc(key.tonic + f.root), quality: f.quality, bass: pc(key.tonic + f.bass) };
  return { key, form: f.label, dom, domMidis: voice(dom), target: tonicChord(key) };
}

/**
 * L'accord joué résout-il la dominante ? ok : c'est bien l'accord de tonique.
 * smooth : chaque note (sauf la basse) est à un ton au plus d'une note de la dominante.
 */
export function checkTension(held, round) {
  if (!matches(held, round.target)) return { ok: false };
  const upper = round.domMidis.slice(1);
  const notes = [...held].sort((a, b) => a - b).slice(1);
  const smooth = notes.every((n) => upper.some((u) => Math.abs(u - n) <= 2));
  return { ok: true, smooth };
}

// ───────────────────────────────────────── 2. Le tour des 12

// Suites de référence, en décalages depuis la tonique.
export const PROGRESSIONS = [
  { id: 'bruno', title: 'Intro de Bruno (♭VI – V7 – i)', mode: 'minor', chords: [[8, 'maj'], [7, '7'], [0, 'm']] },
  { id: 'pop', title: 'Les quatre accords de la pop (I – V – vi – IV)', mode: 'major', chords: [[0, 'maj'], [7, 'maj'], [9, 'm'], [5, 'maj']] },
  { id: '251', title: 'ii – V – I, l’enchaînement du jazz', mode: 'major', chords: [[2, 'm7'], [7, '7'], [0, 'M7']] },
  { id: 'andalouse', title: 'Cadence andalouse (i – ♭VII – ♭VI – V)', mode: 'minor', chords: [[0, 'm'], [10, 'maj'], [8, 'maj'], [7, 'maj']] },
  { id: '50s', title: 'Années 50 (I – vi – IV – V)', mode: 'major', chords: [[0, 'maj'], [9, 'm'], [5, 'maj'], [7, 'maj']] },
].map((p) => ({ ...p, chords: p.chords.map(([off, quality]) => ({ off, quality, bassOff: off })) }));

/** La suite d'un de tes morceaux (première section d'au moins 3 accords), en degrés. */
export function progressionFromSong(song) {
  const all = song.sections.flatMap((s) => s.chords);
  const key = song.key || guessKeys(all)[0];
  if (!key) return null;
  const sec = song.sections.find((s) => new Set(s.chords.map((c) => c.root + c.quality)).size >= 3);
  if (!sec) return null;
  const chords = [];
  for (const c of sec.chords) {
    const prev = chords[chords.length - 1];
    const off = pc(c.root - key.tonic), bassOff = pc((c.bass ?? c.root) - key.tonic);
    if (prev && prev.off === off && prev.quality === c.quality && prev.bassOff === bassOff) continue;
    chords.push({ off, quality: c.quality, bassOff });
  }
  return { id: 'song:' + song.id, title: song.title, mode: key.mode, chords: chords.slice(0, 8), from: key.tonic };
}

/** La suite écrite dans une tonalité : accords prêts à jouer et à vérifier. */
export function transpose(prog, tonic) {
  const key = { tonic: pc(tonic), mode: prog.mode };
  const chords = prog.chords.map((c) => ({ root: pc(tonic + c.off), quality: c.quality, bass: pc(tonic + c.bassOff) }));
  let prev = null;
  const midis = chords.map((ch) => { const v = voice(ch, prev); prev = v.slice(1); return v; });
  return { key, chords, midis };
}

/** Tonalité du tour : on avance d'une case sur le cercle des quintes à chaque fois. */
export const tourTonic = (from, step) => pc(from + 7 * step);

/**
 * Suite du jour : en alternance une suite de référence et un de tes morceaux (s'il y en a).
 * `count` : nombre de tours déjà faits.
 */
export function pickProgression(songs, count) {
  const mine = songs.map(progressionFromSong).filter(Boolean);
  if (mine.length && count % 2 === 1) return mine[Math.floor(count / 2) % mine.length];
  return PROGRESSIONS[Math.floor(count / 2) % PROGRESSIONS.length];
}

// ───────────────────────────────────────── 3. Degré mystère

const DEGREES = {
  major: [[0, 'maj'], [2, 'm'], [4, 'm'], [5, 'maj'], [7, 'maj'], [9, 'm']],
  minor: [[0, 'm'], [3, 'maj'], [5, 'm'], [7, 'maj'], [8, 'maj'], [10, 'maj']],
};
const CADENCE = { major: [[0, 'maj'], [5, 'maj'], [7, 'maj'], [0, 'maj']], minor: [[0, 'm'], [5, 'm'], [7, 'maj'], [0, 'm']] };

/** La tonalité d'un défi « Degré mystère » et la cadence qui la pose à l'oreille. */
export function mysteryKey(rng = Math.random) {
  const key = randomKey(rng, 0.35);
  const chords = CADENCE[key.mode].map(([o, q]) => ({ root: pc(key.tonic + o), quality: q, bass: pc(key.tonic + o) }));
  let prev = null;
  const cadence = chords.map((ch) => { const v = voice(ch, prev); prev = v.slice(1); return v; });
  return { key, cadence };
}

/** Un accord mystère dans la tonalité (jamais deux fois le même de suite). */
export function mysteryRound(key, rng = Math.random, last = null) {
  let d;
  do d = pick(DEGREES[key.mode], rng); while (last && d[0] === last.off && DEGREES[key.mode].length > 1);
  const target = { root: pc(key.tonic + d[0]), quality: d[1], bass: pc(key.tonic + d[0]) };
  return { key, off: d[0], target, roman: analyze(target, key).roman, midis: voice(target) };
}

export const checkMystery = (held, round) => matches(held, round.target);

// ───────────────────────────────────────── suivi : jours joués

export const dayOf = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

/** Jours d'affilée avec une séance terminée, en comptant aujourd'hui ou hier. */
export function streak(history, today = new Date()) {
  const days = new Set(history.filter((h) => h.full).map((h) => h.day));
  const d = new Date(today);
  if (!days.has(dayOf(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days.has(dayOf(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

/** Jours joués sur les 7 derniers (aujourd'hui compris) : l'objectif est hebdomadaire, un jour manqué n'efface rien. */
export function weekDays(history, today = new Date()) {
  const days = new Set(history.map((h) => h.day));
  const d = new Date(today);
  let n = 0;
  for (let i = 0; i < 7; i++) { if (days.has(dayOf(d))) n++; d.setDate(d.getDate() - 1); }
  return n;
}

/** Les 14 derniers jours : 'full' (séance finie), 'some' (un défi au moins), '' (rien). */
export function lastDays(history, today = new Date(), n = 14) {
  const by = new Map();
  for (const h of history) by.set(h.day, by.get(h.day) === 'full' || h.full ? 'full' : 'some');
  const out = [];
  const d = new Date(today);
  d.setDate(d.getDate() - (n - 1));
  for (let i = 0; i < n; i++) { out.push({ day: dayOf(d), state: by.get(dayOf(d)) || '' }); d.setDate(d.getDate() + 1); }
  return out;
}
