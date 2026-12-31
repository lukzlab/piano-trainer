// Jeu libre : l'oreille sur un vrai morceau, et l'impro sur un backing track.
// Logique pure (pas de DOM) : ce qui se teste.
import { pc, spell, guessScales, SCALES } from './theory.js';

/** Recherches YouTube pour l'oreille : des morceaux simples d'abord, plus variés ensuite. */
export const EAR_QUERIES = [
  ['pop piano cover easy', 'pop ballad piano cover', 'chanson française piano cover', 'disney piano cover', 'film soundtrack piano cover'],
  ['soul piano cover', 'pop hits piano cover', 'reggae piano cover', 'gospel piano cover', 'bossa nova piano cover'],
];

/** Une recherche au hasard, selon le nombre d'écoutes déjà faites. */
export function earQuery(rng = Math.random, done = 0) {
  const pool = done < 5 ? EAR_QUERIES[0] : EAR_QUERIES[0].concat(EAR_QUERIES[1]);
  return pool[Math.floor(rng() * pool.length)];
}

/** Les styles d'impro : une gamme (degrés depuis la tonique) et la recherche YouTube qui va avec. */
export const STYLES = [
  { id: 'ballad', title: 'Ballade pop', mode: 'major', steps: SCALES.major, scale: 'gamme majeure', q: (k) => `slow pop ballad backing track ${k} major` },
  { id: 'minor', title: 'Ballade mélancolique', mode: 'minor', steps: SCALES.minor, scale: 'gamme mineure', q: (k) => `sad piano backing track ${k} minor` },
  { id: 'blues', title: 'Blues', mode: 'minor', steps: [0, 3, 5, 6, 7, 10], scale: 'gamme blues', q: (k) => `slow blues backing track ${k}` },
  { id: 'funk', title: 'Funk', mode: 'minor', steps: [0, 2, 3, 5, 7, 9, 10], scale: 'mode dorien (mineur, 6te majeure)', q: (k) => `funk backing track ${k} dorian` },
];
/** Les styles ouverts : la ballade d'abord, le blues et le funk après quelques impros. */
export const stylesFor = (done = 0) => STYLES.filter((s) => s.id === 'ballad' || s.id === 'minor' || done >= 3);

// Tonalités courantes pour les backing tracks (noms anglais pour la recherche).
const EN = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const COMMON = { major: [0, 2, 4, 5, 7, 9, 10, 3, 8], minor: [9, 4, 2, 7, 0, 5, 11] };

/** Un tirage : style + tonique, et la recherche YouTube. */
export function improRound(rng = Math.random, done = 0, avoid = null) {
  const styles = stylesFor(done);
  let r;
  for (let i = 0; i < 8; i++) {
    const style = styles[Math.floor(rng() * styles.length)];
    const pool = COMMON[style.mode];
    const tonic = pool[Math.floor(rng() * pool.length)];
    r = { style: style.id, tonic };
    if (!avoid || avoid.style !== r.style || avoid.tonic !== r.tonic) break;
  }
  return r;
}
export const styleOf = (r) => STYLES.find((s) => s.id === r.style);
export const improKey = (r) => ({ tonic: r.tonic, mode: styleOf(r).mode });
export const improQuery = (r) => styleOf(r).q(EN[r.tonic]);
export const improPcs = (r) => styleOf(r).steps.map((s) => pc(r.tonic + s));

/** Le jour de chaque activité : un jour l'oreille, le lendemain l'impro. */
export function activityOfDay(day) {
  const n = Math.round(Date.parse(day + 'T12:00:00Z') / 864e5);
  return n % 2 === 0 ? 'ear' : 'impro';
}

// Le nom de chaque degré pour le bilan, depuis la tonique.
const DEG = { 0: 'la tonique', 1: 'la ♭2', 2: 'la 2de', 3: 'la tierce mineure', 4: 'la tierce', 5: 'la 4te', 6: 'la note bleue', 7: 'la quinte', 8: 'la 6te mineure', 9: 'la 6te', 10: 'la 7e', 11: 'la sensible' };
export const degreeName = (iv) => DEG[pc(iv)];

/**
 * Bilan d'une impro : les notes jouées (midi) sur la gamme du tirage.
 * { total, inPct, top: [{pc, n, deg}], never: [pc], tips: [texte] }
 */
export function improReport(notes, r) {
  const set = new Set(improPcs(r));
  const key = improKey(r);
  const count = Array(12).fill(0);
  notes.forEach((n) => { count[pc(n)]++; });
  const total = notes.length;
  const inN = notes.filter((n) => set.has(pc(n))).length;
  const inPct = total ? Math.round((100 * inN) / total) : 0;
  const top = [...set].map((p) => ({ pc: p, n: count[p], deg: degreeName(p - r.tonic) }))
    .filter((x) => x.n).sort((a, b) => b.n - a.n).slice(0, 3);
  const never = [...set].filter((p) => !count[p]);
  const out = Array.from({ length: 12 }, (_, p) => p).filter((p) => !set.has(p) && count[p]).sort((a, b) => count[b] - count[a]);
  const tips = [];
  const name = (p) => spell(p, key, true);
  if (total < 20) tips.push('Joue un peu plus longtemps la prochaine fois : le bilan sera plus parlant.');
  else {
    if (inPct < 75) tips.push(`Beaucoup de notes hors gamme (surtout ${name(out[0])}) : appuie-toi sur les touches allumées, puis ose une note hors gamme seulement en passant.`);
    const third = pc(r.tonic + (key.mode === 'minor' ? 3 : 4));
    if (set.has(third) && count[third] < total * 0.08) tips.push(`Pose-toi plus souvent sur la tierce (${name(third)}) : c’est elle qui donne la couleur ${key.mode === 'minor' ? 'mineure' : 'majeure'}.`);
    if (top[0] && top[0].n > total * 0.35) tips.push(`Tu reviens beaucoup sur ${name(top[0].pc)} : varie avec ${never.length ? name(never[0]) : 'les notes voisines'}.`);
    if (never.length && never.length <= 3) tips.push(`Jamais jouée${never.length > 1 ? 's' : ''} : ${never.map(name).join(', ')}. Essaie-${never.length > 1 ? 'les' : 'la'} la prochaine fois.`);
    if (!tips.length) tips.push('Belle impro : la prochaine fois, essaie de finir chaque phrase sur la tonique ou la quinte.');
  }
  return { total, inPct, top, never, out, tips };
}

/** Ce que l'oreille a trouvé : la gamme qui va le mieux avec les notes jouées (un miroir, pas une réponse officielle). */
export function earMirror(notes) {
  if (notes.length < 8) return null;
  const g = guessScales(notes)[0];
  if (!g) return null;
  const count = Array(12).fill(0);
  notes.forEach((n) => { count[pc(n)]++; });
  const top = count.map((n, p) => ({ pc: p, n })).filter((x) => x.n).sort((a, b) => b.n - a.n).slice(0, 4).map((x) => x.pc);
  return { key: g.key, fit: g.fit, out: g.out, top };
}

/** Jauge sans réponse : le plus grand nombre de notes différentes d'une même gamme majeure (ou relative) jouées d'affilée. */
export function earGauge(notes) {
  let best = 0;
  for (let t = 0; t < 12; t++) {
    const set = new Set(SCALES.major.map((x) => pc(t + x)));
    const found = new Set();
    for (let i = notes.length - 1; i >= 0 && set.has(pc(notes[i])); i--) found.add(pc(notes[i]));
    best = Math.max(best, found.size);
  }
  return best;
}

// Le degré d'une note de basse dans une tonalité, lu depuis le majeur (comme ailleurs dans l'appli : i, ♭III, ♭VI…).
const ROMAN = ['I', '♭II', 'II', '♭III', 'III', 'IV', '♯IV', 'V', '♭VI', 'VI', '♭VII', 'VII'];
export const bassDegree = (p, key) => ROMAN[pc(p - key.tonic)];
