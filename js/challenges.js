// Défis sur des morceaux : retrouver à l'oreille les accords d'un extrait connu,
// joué par l'appli (synthé) ou par la vraie vidéo. Logique seule, testée avec `node --test tests/`.
import { pc, identifyChord, analyze, QUALITIES } from './theory.js';
import { voiceAll, matches } from './jazz.js';
import { parseChord } from './examples.js';

export const LEVELS = [
  { n: 1, title: 'Les quatre accords', sub: 'I, IV, V et vi. Au synthé, la tonalité est donnée.' },
  { n: 2, title: 'Tonalité à trouver', sub: 'Le iii, le mineur, les basses qui descendent : à toi de trouver la maison.' },
  { n: 3, title: 'Couleurs jazz et emprunts', sub: 'Accords de 7e et accords hors de la gamme.' },
];

// Boucles connues, une mesure par accord. `video: false` : pas de version de référence à chercher.
// La tonalité est celle de la version la plus connue ; sur la vidéo, la première bonne réponse
// règle la tonalité de la version choisie (une reprise peut être transposée).
export const SONGS = [
  { id: 'let-it-be', title: 'Let It Be', artist: 'The Beatles', level: 1, key: [0, 'major'], bars: 'C G Am F C G F C', bpm: 72, beats: 2, style: 'ballad' },
  { id: 'stand-by-me', title: 'Stand By Me', artist: 'Ben E. King', level: 1, key: [9, 'major'], bars: 'A A F#m F#m D E A A', bpm: 118, beats: 4, style: 'pulse' },
  { id: 'with-or-without-you', title: 'With or Without You', artist: 'U2', level: 1, key: [2, 'major'], bars: 'D A Bm G', bpm: 110, beats: 4, style: 'arp' },
  { id: 'no-woman-no-cry', title: 'No Woman, No Cry', artist: 'Bob Marley', level: 1, key: [0, 'major'], bars: 'C G Am F', bpm: 78, beats: 2, style: 'ballad' },
  { id: 'twist-and-shout', title: 'Twist and Shout', artist: 'The Beatles', level: 1, key: [2, 'major'], bars: 'D G A A', bpm: 124, beats: 2, style: 'pulse' },
  { id: 'knockin', title: 'Knockin’ on Heaven’s Door', artist: 'Bob Dylan', level: 1, key: [7, 'major'], bars: 'G D Am Am G D C C', bpm: 68, beats: 4, style: 'ballad' },
  { id: 'riptide', title: 'Riptide', artist: 'Vance Joy', level: 1, key: [0, 'major'], bars: 'Am G C C', bpm: 101, beats: 4, style: 'pulse' },
  { id: 'zombie', title: 'Zombie', artist: 'The Cranberries', level: 1, key: [7, 'major'], bars: 'Em C G D', bpm: 84, beats: 4, style: 'pulse' },
  { id: 'despacito', title: 'Despacito', artist: 'Luis Fonsi', level: 1, key: [2, 'major'], bars: 'Bm G D A', bpm: 89, beats: 4, style: 'pulse' },
  { id: 'canon', title: 'Canon en ré', artist: 'Pachelbel', level: 2, key: [2, 'major'], bars: 'D A Bm F#m G D G A', bpm: 64, beats: 2, style: 'arp' },
  { id: 'someone-like-you', title: 'Someone Like You', artist: 'Adele', level: 2, key: [9, 'major'], bars: 'A E/G# F#m D', bpm: 67, beats: 4, style: 'arp' },
  { id: 'dont-stop', title: 'Don’t Stop Believin’', artist: 'Journey', level: 2, key: [4, 'major'], bars: 'E B C#m A', bpm: 119, beats: 4, style: 'pulse' },
  { id: 'hallelujah', title: 'Hallelujah', artist: 'Leonard Cohen', level: 2, key: [0, 'major'], bars: 'C Am C Am F G C G', bpm: 56, beats: 3, style: 'arp' },
  { id: 'hit-the-road', title: 'Hit the Road Jack', artist: 'Ray Charles', level: 2, key: [9, 'minor'], bars: 'Am G F E', bpm: 172, beats: 2, style: 'pulse' },
  { id: 'bruno', title: 'We Don’t Talk About Bruno (intro)', artist: 'Encanto', level: 2, key: [0, 'minor'], bars: 'Ab Ab G7 G7 Cm Cm Cm Cm', bpm: 103, beats: 4, style: 'ballad' },
  { id: 'creep', title: 'Creep', artist: 'Radiohead', level: 3, key: [7, 'major'], bars: 'G B C Cm', bpm: 92, beats: 4, style: 'arp' },
  { id: 'feuilles-mortes', title: 'Les feuilles mortes', artist: 'Joseph Kosma', level: 3, key: [7, 'minor'], bars: 'Cm7 F7 BbM7 EbM7 Am7b5 D7 Gm Gm', bpm: 100, beats: 4, style: 'ballad' },
  { id: 'fly-me', title: 'Fly Me to the Moon', artist: 'Frank Sinatra', level: 3, key: [9, 'minor'], bars: 'Am7 Dm7 G7 CM7 FM7 Bm7b5 E7 Am', bpm: 120, beats: 4, style: 'ballad' },
  { id: 'blues', title: 'Blues en do (12 mesures)', artist: 'grille de blues', level: 3, key: [0, 'major'], bars: 'C7 F7 C7 C7 F7 F7 C7 C7 G7 F7 C7 G7', video: false, bpm: 100, beats: 4, style: 'pulse' },
].map((s) => ({ video: true, ...s }));
export const songById = (id) => SONGS.find((s) => s.id === id);

const shift = (ch, k) => ({ root: pc(ch.root + k), quality: ch.quality, bass: pc((ch.bass ?? ch.root) + k) });

/** Le défi prêt à jouer : accords à trouver (sans les répétitions), mesures à jouer, tonalité. */
export function makeChallenge(song) {
  const bars = song.bars.split(' ').map(parseChord);
  const chords = [];
  bars.forEach((c, i) => {
    const prev = chords[chords.length - 1];
    if (!prev || prev.root !== c.root || prev.quality !== c.quality) chords.push({ ...c, bar: i });
  });
  // la boucle revient sur son premier accord : pas besoin de le compter deux fois
  if (chords.length > 1 && chords[chords.length - 1].root === chords[0].root && chords[chords.length - 1].quality === chords[0].quality) chords.pop();
  return { song, key: { tonic: song.key[0], mode: song.key[1] }, bars, chords, midis: voiceAll(bars) };
}

/** La version transposée de k demi-tons (une reprise dans une autre tonalité). */
export function transposeChallenge(ch, k) {
  if (!k) return ch;
  const bars = ch.bars.map((c) => shift(c, k));
  return { ...ch, key: { ...ch.key, tonic: pc(ch.key.tonic + k) }, bars, chords: ch.chords.map((c) => ({ ...shift(c, k), bar: c.bar })), midis: voiceAll(bars) };
}

const THIRD = Object.fromEntries(QUALITIES.map((q) => [q.id, q.third]));
const IVS = Object.fromEntries(QUALITIES.map((q) => [q.id, q.iv]));
const DIM = ['dim', 'dim7', 'm7b5'];

/**
 * L'accord joué est-il le bon ? Pour un accord de trois notes, on accepte qu'il soit enrichi
 * (Am7 pour Am) : ce qui compte ici, c'est la fondamentale et la couleur, majeure ou mineure.
 */
export function same(held, target) {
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

/**
 * La boucle à jouer au synthé, au tempo du morceau, avec un accompagnement simple :
 * 'pulse' (l'accord sur chaque temps), 'ballad' (basse et accord sur le 1, accord sur le 3),
 * 'arp' (arpège en croches). Ce n'est pas l'enregistrement, mais le rythme et la carrure sont là.
 */
export function loopSteps(ch) {
  const { bpm = 90, beats = 4, style = 'ballad' } = ch.song;
  const beat = 60 / bpm;
  const steps = [];
  ch.midis.forEach((m) => {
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
