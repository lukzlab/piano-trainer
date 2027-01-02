import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzePart, findPatterns, distinct, keyboardSvg, outNotes, shiftChord } from '../js/analysis.js';
import { parseChord } from '../js/examples.js';

const grid = (s) => s.split(' ').map(parseChord);

test('Hit the Road Jack en Sol♯ mineur : cadence andalouse, la sensible en rouge', () => {
  const key = { tonic: 8, mode: 'minor' };
  const a = analyzePart(grid('G#m F# E D#'), key, true);
  assert.deepEqual(a.steps.map((s) => s.roman), ['i', '♭VII', '♭VI', 'V']);
  assert.equal(a.patterns[0].id, 'andalouse');
  assert.equal(a.patterns.length, 1, 'la descente mineure est contenue dans l’andalouse');
  assert.match(a.bass.text, /descend pas à pas/);
  const v = a.steps[3];
  assert.equal(v.hot.length, 1);
  assert.equal(v.hot[0] % 12, 7, 'Sol (Fa double dièse) est la note hors gamme');
  assert.match(v.out.text, /sensible/);
  assert.match(v.out.text, /^Sol est la sensible/);
  assert.equal(v.labels[v.hot[0]], 'Sol', 'sur le clavier, la touche s’appelle Sol');
  assert.ok(a.smooth, 'la main droite bouge peu');
  assert.equal(a.voices.length, 3);
});

test('motifs : suite pop décalée, doo-wop, ii – V – I', () => {
  const C = { tonic: 0, mode: 'major' };
  assert.equal(findPatterns(distinct(grid('C G Am F')), C)[0].id, 'pop');
  const z = findPatterns(distinct(grid('Am F C G')), C)[0];
  assert.equal(z.id, 'pop');
  assert.ok(z.rotated, 'Zombie : la suite pop qui démarre ailleurs');
  assert.equal(findPatterns(distinct(grid('C Am F G')), C)[0].id, 'doowop');
  assert.ok(findPatterns(distinct(grid('Dm7 G7 C A7')), C).some((p) => p.id === 'iiVI'));
  assert.deepEqual(findPatterns(distinct(grid('C F C F')), C), []);
});

test('répétitions enlevées, boucle refermée', () => {
  assert.equal(distinct(grid('A A F#m F#m D E A A')).length, 4);
});

test('notes hors gamme : dominante secondaire et emprunt', () => {
  const C = { tonic: 0, mode: 'major' };
  assert.match(outNotes(parseChord('E7'), C, true).text, /Sol♯ monte d’un demi-ton vers La/);
  assert.match(outNotes(parseChord('Fm'), C, true).text, /emprunté/);
  assert.equal(outNotes(parseChord('G7'), C, true), null);
});

test('transposer et dessiner', () => {
  assert.deepEqual(shiftChord({ root: 9, quality: 'm', bass: 9 }, -1), { root: 8, quality: 'm', bass: 8 });
  const s = keyboardSvg({ lh: 44, rh: [59, 63, 68], hot: [63], labels: { 44: 'Sol♯', 59: 'Si', 63: 'Ré♯', 68: 'Sol♯' } });
  assert.match(s, /^<svg/);
  assert.equal((s.match(/class="hot"/g) || []).length, 1);
  assert.match(s, /Do du milieu/);
});

test('Hello : la basse tenue sous deux accords ne casse pas la descente', () => {
  const a = analyzePart(grid('Fm Ab/Eb Eb Db'), { tonic: 5, mode: 'minor' }, true);
  assert.match(a.bass.text, /descend pas à pas/);
  assert.match(a.bass.text, /reste sur Mi♭ pendant deux accords/);
});
