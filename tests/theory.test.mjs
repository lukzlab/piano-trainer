import test from 'node:test';
import assert from 'node:assert/strict';
import { identifyChord, chordName, spell, analyze, guessKeys, keyName } from '../js/theory.js';

const C = 60;
const name = (midis, key) => chordName(identifyChord(midis), key);
const K = (tonic, mode = 'major') => ({ tonic, mode });

test('accords de base', () => {
  assert.equal(name([C, C + 4, C + 7]), 'C');
  assert.equal(name([C + 9, C + 12, C + 16]), 'Am');
  assert.equal(name([C + 11, C + 14, C + 17]), 'B°');
  assert.equal(name([C, C + 7]), 'C5');
  assert.equal(identifyChord([C, C + 4]), null);
});

test('renversements et basse', () => {
  assert.equal(name([C + 4, C + 7, C + 12]), 'C/E');
  assert.equal(name([C, C + 4, C + 7, C + 9]), 'C6');
  assert.equal(name([C - 3, C, C + 4, C + 7]), 'Am7');
});

test('accords enrichis et voicings sans quinte', () => {
  assert.equal(name([C, C + 4, C + 10]), 'C7');
  assert.equal(name([C + 2, C + 5, C + 12]), 'Dm7');
  assert.equal(name([C, C + 4, C + 7, C + 11, C + 14]), 'CM9');
  assert.equal(name([C, C + 4, C + 9, C + 10]), 'C13');
  assert.equal(name([C, C + 3, C + 6, C + 10]), 'Cø7');
  assert.equal(name([C, C + 2, C + 4, C + 7]), 'Cadd9');
});

test('orthographe selon la tonalité', () => {
  assert.equal(spell(10, K(5)), 'B♭');           // Fa majeur
  assert.equal(spell(10, K(4)), 'A♯');           // en Mi majeur, 10 est le ♯IV : La dièse
  assert.equal(spell(1, K(9)), 'C♯');            // La majeur
  assert.equal(spell(6, K(3, 'minor')), 'G♭');   // Mi♭ mineur
  assert.equal(chordName({ root: 10, quality: 'maj' }, K(5)), 'B♭');
  assert.equal(keyName(K(1)), 'D♭ majeur');
  assert.equal(keyName(K(7, 'minor')), 'G mineur');
  assert.equal(keyName(K(3, 'minor'), true), 'Mi♭ mineur');
});

test('degrés et fonctions', () => {
  const c = K(0);
  assert.equal(analyze({ root: 9, quality: 'm7' }, c).roman, 'vi7');
  assert.equal(analyze({ root: 7, quality: '7' }, c).fn, 'dominante');
  assert.equal(analyze({ root: 11, quality: 'm7b5' }, c).roman, 'viiø7');
  assert.equal(analyze({ root: 0, quality: 'M7' }, c).roman, 'IM7');
  const d7 = analyze({ root: 2, quality: '7' }, c);
  assert.equal(d7.kind, 'dominante-secondaire');
  assert.equal(d7.roman, 'V7/V');
  assert.equal(analyze({ root: 4, quality: '7' }, c).roman, 'V7/vi');
  const bb = analyze({ root: 10, quality: 'maj' }, c);
  assert.equal(bb.kind, 'emprunt');
  assert.equal(bb.roman, '♭VII');
  assert.equal(analyze({ root: 5, quality: '7' }, c).kind, 'couleur blues');
  // En la mineur, Mi majeur (V) est dans le ton grâce à la mineure harmonique.
  assert.equal(analyze({ root: 4, quality: 'maj' }, K(9, 'minor')).kind, 'diatonique');
  assert.equal(analyze({ root: 5, quality: 'maj' }, K(9, 'minor')).roman, '♭VI');
});

test('deviner la tonalité', () => {
  const ch = (root, quality) => ({ root, quality });
  // E B C#m A → Mi majeur
  assert.deepEqual(guessKeys([ch(4, 'maj'), ch(11, 'maj'), ch(1, 'm'), ch(9, 'maj')])[0], K(4));
  // Am F C G → la mineur ou Do majeur ; Am en premier et dernier → la mineur
  assert.deepEqual(guessKeys([ch(9, 'm'), ch(5, 'maj'), ch(0, 'maj'), ch(7, 'maj'), ch(9, 'm')])[0], K(9, 'minor'));
  // ii–V–I en Si♭
  assert.deepEqual(guessKeys([ch(0, 'm7'), ch(5, '7'), ch(10, 'M7')])[0], K(10));
});

test('les notes d’un accord s’écrivent depuis sa fondamentale', async () => {
  const { toneNames } = await import('../js/theory.js');
  const n = (root, quality, key) => [...toneNames({ root, quality }, key).values()].join(' ');
  assert.equal(n(4, '7', K(0)), 'E G♯ B D');          // E7 en Do : G♯, pas A♭
  assert.equal(n(11, '9', K(7, 'minor')), 'B C♯ D♯ F♯ A'); // B9 : D♯, pas E♭
  assert.equal(n(0, 'm7b5', K(10)), 'C E♭ G♭ B♭');
});

test('où vit cette note : les tonalités qui la contiennent', async () => {
  const { keysContaining } = await import('../js/theory.js');
  assert.deepEqual(keysContaining([]), []);
  assert.deepEqual(keysContaining([11]), [0, 7, 2, 9, 4, 11, 6]); // Si : de Do à Fa♯, 7 cases voisines
  assert.deepEqual(keysContaining([60, 64, 67]), [0, 7, 5]); // Do majeur : I de Do, V de Fa, IV de Sol
  assert.deepEqual(keysContaining([62, 65, 69]), [0, 10, 5]); // Ré mineur : ii de Do, iii de Si♭, vi de Fa
  assert.deepEqual(keysContaining([60, 61]), [1, 8]); // Do et Do♯ : ensemble en Ré♭ et La♭
  assert.deepEqual(keysContaining([60, 61, 62]), []); // trois demi-tons collés : aucune gamme majeure
});
