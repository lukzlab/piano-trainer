import test from 'node:test';
import assert from 'node:assert/strict';
import { chordName, analyze, identifyChord, toneNames, rootlessDominant } from '../js/theory.js';

const Ab = { tonic: 8, mode: 'major' };
const Cm = { tonic: 0, mode: 'minor' };
const C = { tonic: 0, mode: 'major' };
const names = (ch, key) => [...toneNames(ch, key).values()].join(' ');

test('hors du ton, un accord garde son nom usuel', () => {
  // F à la basse, puis B D : en La♭ majeur, on écrit B°/F et non C♭°/F
  assert.equal(chordName(identifyChord([53, 59, 62]), Ab), 'B°/F');
  assert.equal(chordName(identifyChord([47, 55, 62]), Ab), 'G/B');
  assert.equal(names({ root: 11, quality: 'dim', bass: 11 }, Ab), 'B D F');
  // dans le ton, l'écriture de la tonalité reste : D♭ en La♭, B♭ en Fa
  assert.equal(chordName({ root: 1, quality: 'maj', bass: 1 }, Ab), 'D♭');
  assert.equal(chordName({ root: 1, quality: 'maj', bass: 1 }, C), 'D♭');
  assert.equal(chordName({ root: 4, quality: '7', bass: 4 }, C), 'E7');
});

test('B°, Dm6 et G/B en Do mineur : la dominante, sous trois formes', () => {
  const dm6 = identifyChord([50, 53, 57, 59]);
  assert.equal(chordName(dm6, Cm), 'Dm6');
  const a = analyze(dm6, Cm);
  assert.deepEqual([a.roman, a.fn, a.rootless.root, a.rootless.quality], ['V9', 'dominante', 7, '9']);
  const b = analyze(identifyChord([47, 50, 53]), Cm);
  assert.deepEqual([b.roman, b.fn, b.rootless.root], ['vii°', 'dominante', 7]);
  const g = analyze(identifyChord([47, 55, 62]), Cm);
  assert.deepEqual([g.roman, g.fn], ['V', 'dominante']);
});

test('dans la mauvaise tonalité, la dominante sans fondamentale reste reconnue', () => {
  const a = analyze(identifyChord([50, 53, 57, 59]), Ab);
  assert.equal(a.kind, 'dominante-secondaire');
  assert.equal(a.roman, 'V9/iii');
});

test('un m6 dans le ton reste un m6', () => {
  const a = analyze({ root: 2, quality: 'm6', bass: 2 }, C);
  assert.equal(a.kind, 'diatonique');
  assert.equal(a.roman, 'ii6');
});

test('B°7 : la dominante choisie dépend de la tonalité', () => {
  assert.equal(rootlessDominant({ root: 11, quality: 'dim7' }, C).root, 7); // G7♭9 → C
  assert.equal(rootlessDominant({ root: 11, quality: 'dim7' }, { tonic: 3, mode: 'major' }).root, 10); // B♭7♭9 → E♭
});

test('F–A♭–B–D en Do mineur : B°7/F, la dominante G7♭9 sans G', async () => {
  const { nameInKey } = await import('../js/theory.js');
  const ch = nameInKey(identifyChord([53, 56, 59, 62]), Cm);
  assert.equal(chordName(ch, Cm), 'B°7/F');
  assert.equal(names(ch, Cm), 'B D F A♭');
  const a = analyze(ch, Cm);
  assert.deepEqual([a.roman, a.fn, a.rootless.quality], ['vii°7', 'dominante', '7b9']);
  // B°/F (F B D) : G7 sans G
  assert.equal(chordName(identifyChord([53, 59, 62]), Cm), 'B°/F');
});

test('double lecture : le nom qui colle à la tonalité', async () => {
  const { nameInKey, identifyChord: id, chordName } = await import('../js/theory.js');
  const Cm = { tonic: 0, mode: 'minor' };
  const Am = { tonic: 9, mode: 'minor' };
  const C = { tonic: 0, mode: 'major' };
  // Mi♭ · Sol · Si♭ · Do, Mi♭ à la basse : E♭6 hors contexte, Cm7/E♭ en Do mineur
  const eb6 = id([63, 67, 70, 72]);
  assert.equal(chordName(eb6, null), 'E♭6');
  const r = nameInKey(eb6, Cm);
  assert.deepEqual([r.root, r.quality, r.bass], [0, 'm7', 3]);
  // C6 reste C6 en Do majeur, devient Am7/C en La mineur
  const c6 = id([48, 52, 55, 57]);
  assert.equal(nameInKey(c6, C).quality, '6');
  assert.deepEqual([nameInKey(c6, Am).root, nameInKey(c6, Am).quality], [9, 'm7']);
  // Un accord sans double lecture ne bouge pas
  const g = id([55, 59, 62]);
  assert.deepEqual(nameInKey(g, Cm), g);
});
