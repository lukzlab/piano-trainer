// Jeu libre : l'oreille sur un vrai morceau, et l'impro sur un backing track.
// Logique pure (pas de DOM) : ce qui se teste.
import { pc, spell, guessScales, SCALES } from './theory.js';

/**
 * Des morceaux connus à l'harmonie simple, cherchés dans leur version originale
 * (pas de reprise au piano : voir les mains, c'est lire la réponse au lieu de l'écouter).
 * Niveau 1 : 3 ou 4 accords qui tournent ; niveau 2 : plus variés.
 */
export const EAR_SONGS = [
  ['Let It Be', 'The Beatles', 1], ['Someone Like You', 'Adele', 1], ['Stand By Me', 'Ben E. King', 1],
  ["I'm Yours", 'Jason Mraz', 1], ['Perfect', 'Ed Sheeran', 1], ['Zombie', 'The Cranberries', 1],
  ["Don't Stop Believin'", 'Journey', 1], ['With or Without You', 'U2', 1], ['Apologize', 'OneRepublic', 1],
  ['Shallow', 'Lady Gaga', 1], ['Hey Soul Sister', 'Train', 1], ['Hello', 'Adele', 1],
  ['Fix You', 'Coldplay', 1], ['Dernière danse', 'Indila', 1], ['Je veux', 'Zaz', 1],
  ['Les Champs-Élysées', 'Joe Dassin', 1], ['Papaoutai', 'Stromae', 1], ['Elle me dit', 'Mika', 1],
  ['La grenade', 'Clara Luciani', 1], ['Tout oublier', 'Angèle', 1], ['Riptide', 'Vance Joy', 1],
  ['Say Something', 'A Great Big World', 1], ['Photograph', 'Ed Sheeran', 1], ['Aline', 'Christophe', 1],
  ['Someone You Loved', 'Lewis Capaldi', 2], ['All of Me', 'John Legend', 2], ['Just the Way You Are', 'Bruno Mars', 2],
  ['Creep', 'Radiohead', 2], ['Yesterday', 'The Beatles', 2], ['Imagine', 'John Lennon', 2],
  ["Isn't She Lovely", 'Stevie Wonder', 2], ['Get Lucky', 'Daft Punk', 2], ['Valerie', 'Amy Winehouse', 2],
  ['Sunday Morning', 'Maroon 5', 2], ['Englishman in New York', 'Sting', 2], ['La vie en rose', 'Édith Piaf', 2],
];

/** Un morceau au hasard (le niveau 2 s'ouvre après 5 écoutes) et sa recherche : la version originale. */
export function earQuery(rng = Math.random, done = 0, avoid = null) {
  const pool = EAR_SONGS.filter((s) => s[2] === 1 || done >= 5);
  let q;
  for (let i = 0; i < 8; i++) {
    const [t, a] = pool[Math.floor(rng() * pool.length)];
    q = t + ' ' + a + ' official audio';
    if (q !== avoid) break;
  }
  return q;
}

/** Les vidéos qui montrent la réponse (tutos, reprises au clavier, accords) : masquées pour l'oreille. */
export const SHOWS_ANSWER = /tuto|tutorial|lesson|le[cç]on|synthesia|how to play|comment jouer|piano cover|cover piano|easy piano|piano easy|chords?\b|accords|karaoke|sheet music|partition/i;

/** Les compilations (« Top 100 », mix de 2 h…) : on ne sait plus quel morceau on écoute. */
export const COMPILATION = /\btop ?\d+|billboard|playlist|\bmix\b|compilation|best songs|greatest hits|non[- ]?stop|\d+ ?(hours?|heures?)\b|\bhits 20\d\d/i;
/** Ce qu'on masque dans les résultats pour l'oreille. */
export const EAR_HIDE = new RegExp(SHOWS_ANSWER.source + '|' + COMPILATION.source, 'i');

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

// La tonalité écrite dans le titre d'une vidéo : « A minor », « Em », « in Bb », « La mineur »…
const LETTER = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const FR_NOTE = { do: 0, 'ré': 2, re: 2, mi: 4, fa: 5, sol: 7, la: 9, si: 11 };
const acc = (a) => (!a ? 0 : /#|♯|sharp|dièse|diese/i.test(a) ? 1 : -1);
export function titleKey(title = '') {
  const t = String(title);
  let m = t.match(/(?:^|[^\w#♯♭])([A-Ga-g])(#|♯|b|♭|\s?-?sharp|\s?-?flat)?\s?(minor|min|major|maj)\b/i)
    || t.match(/(?<!\bI)(?:^|[^\w#♯♭])([A-G])(#|♯|b|♭)?(m)(?![\w#♯])/); // « Em », mais pas « I Am »
  if (m) {
    const mode = /^m(in(or)?)?$/.test(m[3]) || /^minor|^min$/i.test(m[3]) ? 'minor' : 'major';
    return { tonic: (LETTER[m[1].toUpperCase()] + acc(m[2]) + 12) % 12, mode };
  }
  m = t.match(/\b(do|ré|re|mi|fa|sol|la|si)\s?(#|♯|b|♭|dièse|diese|bémol|bemol)?\s(mineur|majeur)\b/i);
  if (m) return { tonic: (FR_NOTE[m[1].toLowerCase()] + acc(m[2]) + 12) % 12, mode: /mineur/i.test(m[3]) ? 'minor' : 'major' };
  m = t.match(/\b(?:in|key of)\s([A-G])(#|♯|b|♭)?(?![\w#♯])/);
  if (m) return { tonic: (LETTER[m[1]] + acc(m[2]) + 12) % 12, mode: null };
  return null;
}

/** La vidéo choisie est dans une autre tonalité que le tirage : on adapte le tirage à la vidéo. */
export function fitRound(r, title) {
  const k = titleKey(title);
  if (!k) return null;
  const st = styleOf(r);
  const mode = k.mode || st.mode;
  const style = mode === st.mode ? st.id : mode === 'major' ? 'ballad' : 'minor';
  if (k.tonic === r.tonic && style === r.style) return null;
  return { style, tonic: k.tonic };
}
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

/**
 * Les basses qui piègent : une basse n'est pas toujours la fondamentale de l'accord.
 * sp(pc) écrit une note. Renvoie une phrase, ou null.
 */
export function bassHint(p, key, sp) {
  const t = key.tonic, iv = pc(p - t), m = key.mode === 'minor' ? 'm' : '';
  if (iv === 11) return `${sp(p)} (VII) : souvent le V renversé, ${sp(t + 7)}/${sp(p)}. La sensible à la basse monte d’un demi-ton vers ${sp(t)}, la maison.`;
  if (iv === 4 && !m) return `${sp(p)} (III) : souvent la maison renversée, ${sp(t)}/${sp(p)}, plutôt qu’un accord de III.`;
  if (iv === 3 && m) return `${sp(p)} (♭III) : l’accord de ♭III, ou la maison renversée, ${sp(t)}m/${sp(p)}.`;
  if (iv === 10 && !m) return `${sp(p)} (♭VII) : un accord emprunté au mineur, très courant en pop et en rock.`;
  if (iv === 10 && m) return `${sp(p)} (♭VII) : l’accord de ♭VII, ou ♭III renversé (${sp(t + 3)}/${sp(p)}) : c’est souvent une basse qui descend pas à pas vers le ♭VI.`;
  if (iv === 7) return null;
  return null;
}
