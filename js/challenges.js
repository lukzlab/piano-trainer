// Défis sur des morceaux : retrouver à l'oreille les accords d'un extrait connu,
// joué par l'appli (synthé) ou par la vraie vidéo. Logique seule, testée avec `node --test tests/`.
import { pc, identifyChord, analyze, QUALITIES, SCALES } from './theory.js';
import { voiceAll, matches } from './jazz.js';
import { parseChord } from './examples.js';

export const LEVELS = [
  { n: 1, title: 'Les quatre accords', sub: 'I, IV, V et vi : les accords les plus courants.' },
  { n: 2, title: 'Mineur et basses qui bougent', sub: 'Le iii, les morceaux en mineur, les basses qui descendent.' },
  { n: 3, title: 'Couleurs jazz et emprunts', sub: 'Accords de 7e et accords hors de la gamme.' },
];

// Boucles connues, une mesure par accord. `video: false` : pas de version de référence à chercher.
// `parts` : le morceau découpé (intro, couplet, refrain…) quand une seule boucle ne suffit pas.
// Une basse écrite après « / » (A/C♯) compte : c'est elle qui fait monter ou descendre la ligne.
// La tonalité est celle de la version la plus connue ; sur la vidéo, la première bonne réponse
// règle la tonalité de la version choisie (une reprise peut être transposée).
export const SONGS = [
  { id: 'let-it-be', title: 'Let It Be', artist: 'The Beatles', level: 1, key: [0, 'major'], bars: 'C G Am F C G F C', parts: [['Intro et couplet', 'C G Am F C G F C'], ['Refrain', 'Am G F C C G F C']], bpm: 72, beats: 2, style: 'ballad' },
  { id: 'stand-by-me', title: 'Stand By Me', artist: 'Ben E. King', level: 1, key: [9, 'major'], bars: 'A A F#m F#m D E A A', bpm: 118, beats: 4, style: 'pulse' },
  { id: 'with-or-without-you', title: 'With or Without You', artist: 'U2', level: 1, key: [2, 'major'], bars: 'D A Bm G', bpm: 110, beats: 4, style: 'arp' },
  { id: 'no-woman-no-cry', title: 'No Woman, No Cry (live 1975)', artist: 'Bob Marley', level: 1, key: [1, 'major'], bars: 'Db Ab Bbm Gb', bpm: 78, beats: 2, style: 'ballad' },
  { id: 'twist-and-shout', title: 'Twist and Shout', artist: 'The Beatles', level: 1, key: [2, 'major'], bars: 'D G A A', bpm: 124, beats: 2, style: 'pulse' },
  { id: 'knockin', title: 'Knockin’ on Heaven’s Door', artist: 'Bob Dylan', level: 1, key: [7, 'major'], bars: 'G D Am Am G D C C', bpm: 68, beats: 4, style: 'ballad' },
  { id: 'riptide', title: 'Riptide', artist: 'Vance Joy', level: 1, key: [1, 'major'], bars: 'Bbm Ab Db Db', bpm: 101, beats: 4, style: 'pulse' },
  { id: 'zombie', title: 'Zombie', artist: 'The Cranberries', level: 1, key: [7, 'major'], bars: 'Em C G D', bpm: 84, beats: 4, style: 'pulse' },
  { id: 'despacito', title: 'Despacito', artist: 'Luis Fonsi', level: 1, key: [2, 'major'], bars: 'Bm G D A', bpm: 89, beats: 4, style: 'pulse' },
  { id: 'canon', title: 'Canon en ré', artist: 'Pachelbel', level: 2, key: [2, 'major'], bars: 'D A Bm F#m G D G A', parts: [['Les accords', 'D A Bm F#m G D G A'], ['Au piano : la basse qui descend', 'D A/C# Bm F#m/A G D/F# G A']], bpm: 64, beats: 2, style: 'arp' },
  { id: 'someone-like-you', title: 'Someone Like You', artist: 'Adele', level: 2, key: [9, 'major'], bars: 'A E/G# F#m D', bpm: 67, beats: 4, style: 'arp' },
  { id: 'dont-stop', title: 'Don’t Stop Believin’', artist: 'Journey', level: 2, key: [4, 'major'], bars: 'E B C#m A', bpm: 119, beats: 4, style: 'pulse' },
  { id: 'hallelujah', title: 'Hallelujah', artist: 'Leonard Cohen', level: 2, key: [0, 'major'], bars: 'C Am C Am F G C G', parts: [['Intro', 'C Am C Am'], ['Couplet', 'C Am C Am F G C G C F G Am F G E7 Am'], ['Refrain', 'F Am F C G C']], bpm: 56, beats: 3, style: 'arp' },
  { id: 'hit-the-road', title: 'Hit the Road Jack', artist: 'Ray Charles', level: 2, key: [9, 'minor'], bars: 'Am G F E', bpm: 172, beats: 2, style: 'pulse' },
  { id: 'bruno', title: 'We Don’t Talk About Bruno (intro)', artist: 'Encanto', level: 2, key: [0, 'minor'], bars: 'Ab Ab G7 G7 Cm Cm Cm Cm', bpm: 103, beats: 4, style: 'ballad' },
  { id: 'creep', title: 'Creep', artist: 'Radiohead', level: 3, key: [7, 'major'], bars: 'G B C Cm', bpm: 92, beats: 4, style: 'arp' },
  { id: 'feuilles-mortes', title: 'Les feuilles mortes', artist: 'Joseph Kosma', level: 3, key: [7, 'minor'], bars: 'Cm7 F7 BbM7 EbM7 Am7b5 D7 Gm Gm', bpm: 100, beats: 4, style: 'ballad' },
  { id: 'fly-me', title: 'Fly Me to the Moon', artist: 'Frank Sinatra', level: 3, key: [9, 'minor'], bars: 'Am7 Dm7 G7 CM7 FM7 Bm7b5 E7 Am', bpm: 120, beats: 4, style: 'ballad' },
  { id: 'blues', title: 'Blues en do (12 mesures)', artist: 'grille de blues', level: 3, key: [0, 'major'], bars: 'C7 F7 C7 C7 F7 F7 C7 C7 G7 F7 C7 G7', video: false, bpm: 100, beats: 4, style: 'pulse' },
].map((s) => ({ video: true, ...s }));
export const songById = (id) => SONGS.find((s) => s.id === id);

const shift = (ch, k) => ({ root: pc(ch.root + k), quality: ch.quality, bass: pc((ch.bass ?? ch.root) + k) });

const sameChord = (a, b) => a.root === b.root && a.quality === b.quality && (a.bass ?? a.root) === (b.bass ?? b.root);

/**
 * Le défi prêt à jouer : accords à trouver (sans les répétitions), mesures à jouer, tonalité.
 * parts : [{ name, from, to, barFrom, barTo }] (to et barTo exclus) ; chaque accord sait à quelle partie il appartient.
 */
export function makeChallenge(song) {
  const src = song.parts || [[null, song.bars]];
  const bars = [], chords = [], parts = [];
  src.forEach(([name, line], p) => {
    const pb = line.split(' ').map(parseChord);
    const from = chords.length, barFrom = bars.length;
    pb.forEach((c, i) => {
      const prev = chords.length > from ? chords[chords.length - 1] : null;
      if (!prev || !sameChord(prev, c)) chords.push({ ...c, bar: barFrom + i, part: p });
    });
    // la boucle revient sur son premier accord : pas besoin de le compter deux fois
    if (chords.length - from > 1 && sameChord(chords[chords.length - 1], chords[from])) chords.pop();
    bars.push(...pb);
    parts.push({ name, from, to: chords.length, barFrom, barTo: bars.length });
  });
  return { song, key: { tonic: song.key[0], mode: song.key[1] }, bars, chords, parts, midis: voiceAll(bars) };
}

/** La version transposée de k demi-tons (une reprise dans une autre tonalité). */
export function transposeChallenge(ch, k) {
  if (!k) return ch;
  const bars = ch.bars.map((c) => shift(c, k));
  return { ...ch, key: { ...ch.key, tonic: pc(ch.key.tonic + k) }, bars, chords: ch.chords.map((c) => ({ ...shift(c, k), bar: c.bar, part: c.part })), midis: voiceAll(bars) };
}

const THIRD = Object.fromEntries(QUALITIES.map((q) => [q.id, q.third]));
const IVS = Object.fromEntries(QUALITIES.map((q) => [q.id, q.iv]));
const DIM = ['dim', 'dim7', 'm7b5'];

/**
 * L'accord joué est-il le bon ? Pour un accord de trois notes, on accepte qu'il soit enrichi
 * (Am7 pour Am) : ce qui compte ici, c'est la fondamentale et la couleur, majeure ou mineure.
 */
export function same(held, target) {
  // un renversement écrit (A/C♯) : la note grave doit être la bonne
  if ((target.bass ?? target.root) !== target.root && (!held.length || pc(Math.min(...held)) !== target.bass)) return false;
  if (matches(held, target)) return true;
  if (IVS[target.quality].length > 3) return false;
  const id = identifyChord(held);
  return !!id && id.root === target.root && THIRD[id.quality] === THIRD[target.quality] && DIM.includes(id.quality) === DIM.includes(target.quality);
}

/**
 * Sur la vidéo, la tonalité de la version n'est pas connue : le premier accord, s'il a la bonne
 * couleur, fixe le décalage. Renvoie le décalage trouvé, ou null.
 */
export function offsetFromFirst(held, first) {
  for (let k = 0; k < 12; k++) if (same(held, shift(first, k))) return k;
  return null;
}

export const romanOf = (ch, key) => analyze(ch, key).roman;

/** Le relatif : la tonalité qui a la même gamme (La mineur pour Do majeur, Mi♭ majeur pour Do mineur). */
export const relativeOf = (k) => (k.mode === 'major' ? { tonic: pc(k.tonic + 9), mode: 'minor' } : { tonic: pc(k.tonic + 3), mode: 'major' });

/**
 * Première étape d'un défi : trouver la maison du morceau. Ce qu'il joue, lu par rapport à la tonalité :
 * - une note seule : { kind: 'note' } si c'est la tonique (rel: true pour celle du relatif), sinon null (il cherche) ;
 * - un accord : 'ok' (l'accord de la tonique, ou celui du relatif, rel: true : même gamme),
 *   'color' (la bonne note, mais majeur au lieu de mineur ou l'inverse),
 *   'other' (une autre tonalité : sur une reprise transposée, offset dit de combien), 'wrong' (ni majeur ni mineur).
 */
/**
 * Combien des 7 notes de la gamme il a trouvées d'affilée (0 à 1) : on remonte depuis la dernière note
 * jouée jusqu'à la première qui sort de la gamme. Rejouer la même note ne fait pas monter la jauge.
 */
export function scaleFit(notes, key) {
  const set = new Set(SCALES[key.mode].map((x) => pc(key.tonic + x)));
  const found = new Set();
  for (let i = notes.length - 1; i >= 0 && set.has(pc(notes[i])); i--) found.add(pc(notes[i]));
  return found.size / set.size;
}

/** L'accord joué, vu comme une maison possible : { tonic, mode }, ou null (pas un accord majeur ou mineur). */
export function homeOf(held) {
  if (new Set(held.map(pc)).size < 3) return null;
  const id = identifyChord(held);
  if (!id || DIM.includes(id.quality) || id.quality === 'aug') return null;
  return { tonic: id.root, mode: THIRD[id.quality] === 'm' ? 'minor' : 'major' };
}

/**
 * La maison qu'il a validée, jugée par rapport à la tonalité : 'ok' (rel: true pour le relatif),
 * sinon 'color' (bonne tonique, autre couleur) ou 'other', avec le décalage d'une reprise transposée.
 */
export function judgeHome(home, key) {
  const rel = relativeOf(key);
  if (home.tonic === key.tonic && home.mode === key.mode) return { kind: 'ok' };
  if (home.tonic === rel.tonic && home.mode === rel.mode) return { kind: 'ok', rel: true };
  const offset = pc(home.tonic - (home.mode === key.mode ? key.tonic : rel.tonic));
  return { kind: home.tonic === key.tonic ? 'color' : 'other', offset };
}

export function keyAnswer(held, key) {
  const pcs = [...new Set(held.map(pc))];
  const rel = relativeOf(key);
  if (pcs.length === 1) return pcs[0] === key.tonic ? { kind: 'note' } : pcs[0] === rel.tonic ? { kind: 'note', rel: true } : null;
  if (pcs.length < 3) return null;
  const id = identifyChord(held);
  if (!id || DIM.includes(id.quality) || id.quality === 'aug') return { kind: 'wrong' };
  const mode = THIRD[id.quality] === 'm' ? 'minor' : 'major';
  if (id.root === key.tonic && mode === key.mode) return { kind: 'ok' };
  if (id.root === rel.tonic && mode === rel.mode) return { kind: 'ok', rel: true };
  if (id.root === key.tonic) return { kind: 'color' };
  return { kind: 'other', key: { tonic: id.root, mode }, offset: pc(id.root - (mode === key.mode ? key.tonic : rel.tonic)) };
}

/**
 * La boucle à jouer au synthé, au tempo du morceau, avec un accompagnement simple :
 * 'pulse' (l'accord sur chaque temps), 'ballad' (basse et accord sur le 1, accord sur le 3),
 * 'arp' (arpège en croches). Ce n'est pas l'enregistrement, mais le rythme et la carrure sont là.
 */
export function loopSteps(ch, part = null) {
  const { bpm = 90, beats = 4, style = 'ballad' } = ch.song;
  const beat = 60 / bpm;
  const steps = [];
  const p = part === null ? null : ch.parts[part];
  (p ? ch.midis.slice(p.barFrom, p.barTo) : ch.midis).forEach((m) => {
    const bass = m[0], up = m.slice(1);
    if (style === 'arp') {
      const cyc = [bass, ...up, ...up.slice(0, -1).reverse()];
      for (let i = 0; i < beats * 2; i++) steps.push({ midis: [cyc[i % cyc.length]], dur: beat / 2 });
    } else if (style === 'pulse') {
      for (let i = 0; i < beats; i++) steps.push({ midis: i % 2 === 0 ? m : up, dur: beat });
    } else {
      for (let i = 0; i < beats; i += 2) steps.push({ midis: i === 0 ? m : up, dur: beat * Math.min(2, beats - i) });
    }
  });
  return steps;
}

/**
 * Pourquoi ça marche : quelques lignes par morceau, en degrés (elles restent justes si la vidéo
 * choisie est transposée). Affichées quand le morceau est trouvé, ou quand la réponse est donnée.
 */
export const ANALYSES = {
  'let-it-be': [
    'I – V – vi – IV : la suite la plus jouée de la pop. On part de la maison (I), la tension monte (V), le vi apporte la mélancolie, le IV adoucit.',
    'La seconde moitié rentre par V – IV – I : finir par IV → I donne cette fin douce, « recueillie », qu’on entend dans les hymnes.',
  ],
  'stand-by-me': [
    'I – vi – IV – V : la suite « années 50 » (on l’appelle aussi doo-wop). Le V, en dernier, relance chaque fois vers la maison.',
    'Chaque accord dure deux mesures : la ligne de basse, très connue, a le temps de dessiner l’accord.',
  ],
  'with-or-without-you': [
    'Les quatre accords de Let It Be, dans le même ordre : I – V – vi – IV. Toute la chanson tourne dessus.',
    'Ce n’est pas l’harmonie qui fait monter l’émotion, c’est l’intensité : les mêmes accords, joués de plus en plus fort.',
  ],
  'no-woman-no-cry': [
    'Encore I – V – vi – IV. Souvent joué avec le V renversé (sa tierce à la basse) : la basse descend alors note à note, 1 – 7 – 6, avant le IV.',
    'Le reggae place l’accord sur les contretemps : écoute où tombent les accords, pas seulement lesquels.',
  ],
  'twist-and-shout': [
    'I – IV – V : les trois accords du rock’n’roll. Le V reste longtemps suspendu : la tension s’accumule avant de retomber sur le I.',
  ],
  knockin: [
    'I – V – ii, puis I – V – IV : le ii et le IV jouent le même rôle (le « départ ») et ont deux notes en commun. Ils s’échangent facilement.',
    'Essaie de remplacer l’un par l’autre : la chanson garde son sens, seule la couleur change (le ii est plus sombre).',
  ],
  riptide: [
    'vi – V – I : commencer par le vi fait croire à une tonalité mineure… puis le I remet tout en majeur. C’est le jeu entre une tonalité et sa relative.',
  ],
  zombie: [
    'vi – IV – I – V : les quatre accords de la pop, mais en partant du vi. Même matériau que Let It Be, couleur beaucoup plus sombre.',
    'Le point de départ d’une boucle change tout : la maison « ressentie » glisse vers le vi.',
  ],
  despacito: [
    'La boucle de Zombie, vi – IV – I – V, exactement dans le même ordre. Ce qui change, c’est le rythme (reggaeton) et le tempo.',
    'Preuve que la grille ne fait pas le style : le même enchaînement peut être rageur ou dansant.',
  ],
  canon: [
    'I – V – vi – iii – IV – I – IV – V : les accords descendent d’une quarte, puis remontent d’une seconde, et ainsi de suite : un escalier qui descend doucement.',
    'Au piano, on renverse un accord sur deux (A/C♯, F♯m/A, D/F♯) : la basse descend alors note à note, Ré – Do♯ – Si – La – Sol – Fa♯. Les accords sont les mêmes, c’est la ligne de basse qui crée ce mouvement.',
    'Le iii est rare en pop : c’est lui qui donne cette couleur « ancienne ». Des centaines de chansons reprennent cette grille.',
  ],
  'someone-like-you': [
    'I – V – vi – IV, avec le V renversé : sa tierce à la basse fait descendre la basse d’un demi-ton, puis d’un ton (1 – 7 – 6). Plus fluide qu’un V en position normale.',
    'Le piano arpège les accords : la basse renversée s’entend nettement sur la première note de chaque mesure.',
  ],
  'dont-stop': [
    'I – V – vi – IV, comme Let It Be, mais en boucle rapide au piano. La mélodie de piano reste sur les notes communes aux accords : c’est ce qui la rend si fluide.',
  ],
  hallelujah: [
    'I – vi en balancier, puis IV – V. Les paroles décrivent l’harmonie : « the fourth, the fifth » (le IV, le V), « the minor fall, the major lift » (la chute vers un accord mineur, le retour au majeur).',
    'À trois temps (6/8) : compte « 1-2-3, 4-5-6 », l’accord change sur le 1.',
    'Fin du couplet : I – IV – V – vi (« the fourth, the fifth, the minor fall ») qui monte marche par marche, puis IV – V – V7/vi – vi. Ce V7/vi (E7 en Do) n’est pas dans la gamme : son Sol♯ monte d’un demi-ton vers La. C’est le V du vi, une « dominante secondaire » : elle donne cette montée, cet élan juste avant « Hallelujah ».',
    'Le refrain : IV – vi – IV – I – V – I. Il repart du IV, la sous-dominante, et revient à la maison par le V.',
  ],
  'hit-the-road': [
    'i – ♭VII – ♭VI – V : la « cadence andalouse ». La basse descend note à note sur quatre marches jusqu’au V.',
    'Le V est majeur (sa tierce, la sensible, vient du mineur harmonique) : il tire fort vers le i, et la boucle repart.',
  ],
  bruno: [
    '♭VI – V7 – i : le ♭VI prépare, le V7 tend (avec la sensible, du mineur harmonique), le i résout. Tension puis résolution, en mineur.',
    'C’est l’intro que tu as décryptée : les accords du piano (m6 sur le 2e degré, V renversé, diminué sur la 4te) sont trois « habits » de ce même V7.',
  ],
  creep: [
    'I – III – IV – iv : le III est majeur alors que la gamme attend un iii mineur. C’est un emprunt, la surprise qui fait toute la chanson.',
    'Le IV devient iv (mineur) : un accord emprunté au mode mineur. Une note baisse d’un demi-ton, et tout devient triste.',
  ],
  'feuilles-mortes': [
    'Deux ii – V – I d’affilée : un vers la relative majeure (iv7 – ♭VII7 – ♭IIIM7), puis un vers le mineur (iiø7 – V7 – i).',
    'Les fondamentales descendent de quinte en quinte : sur ta boussole, le trajet fait le tour du cercle. C’est la grille de base du jazz.',
  ],
  'fly-me': [
    'i7 – iv7 – ♭VII7 – ♭IIIM7 – ♭VIM7 – iiø7 – V7 – i : toute la gamme, chaque fondamentale une quinte sous la précédente. Le cycle des quintes à l’état pur.',
    'Chaque accord a sa 7e : en jazz, l’accord de 4 sons est la norme. La 7e de chaque accord glisse d’un ton ou d’un demi-ton vers la tierce du suivant : la main bouge à peine.',
  ],
  blues: [
    'Douze mesures : 4 de I, 2 de IV, 2 de I, puis V – IV – I – V pour relancer. Une forme si stable qu’on la joue sans se parler.',
    'Tous les accords sont des 7 de dominante, même le I : « faux » en théorie classique, c’est exactement la couleur du blues.',
  ],
};
