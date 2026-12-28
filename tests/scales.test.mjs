import test from 'node:test';
import assert from 'node:assert/strict';
import { guessScales, scaleNoteNames, scaleName } from '../js/theory.js';

const notes = (s) => s.split(' ').map(Number);

test('une improvisation en Sol majeur, appuyée sur Sol à la basse', () => {
  // Sol grave, puis G A B D E F# en haut
  const g = guessScales(notes('43 67 69 71 74 76 78 79 74 71'));
  assert.equal(scaleName(g[0]), 'G majeur');
  assert.deepEqual(scaleNoteNames(g[0]), ['G', 'A', 'B', 'C', 'D', 'E', 'F♯']);
  assert.deepEqual(g[0].out, []);
});

test('mêmes notes, basse sur Mi : Mi mineur plutôt que Sol majeur', () => {
  const g = guessScales(notes('40 52 67 69 71 74 76 78 71 67'));
  assert.equal(scaleName(g[0], true), 'Mi mineur');
});

test('la sensible jouée fait apparaître le mineur harmonique, bien écrit', () => {
  const g = guessScales(notes('45 69 71 72 74 76 77 80 81 76 80 81'));
  assert.equal(scaleName(g[0]), 'A mineur harmonique');
  assert.deepEqual(scaleNoteNames(g[0], true), ['La', 'Si', 'Do', 'Ré', 'Mi', 'Fa', 'Sol♯']);
});

test('une note hors gamme est signalée, la gamme reste la plus proche', () => {
  const g = guessScales(notes('48 60 62 64 65 67 69 71 72 63'));
  assert.equal(scaleName(g[0]), 'C majeur');
  assert.deepEqual(g[0].out, [3]);
});

test('rien joué : rien à deviner', () => {
  assert.deepEqual(guessScales([]), []);
});
