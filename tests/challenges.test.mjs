import test from 'node:test';
import assert from 'node:assert/strict';
import { SONGS, songById, makeChallenge, transposeChallenge, same, offsetFromFirst, romanOf } from '../js/challenges.js';
import { chordName } from '../js/theory.js';

test('toutes les grilles se lisent', () => {
  for (const s of SONGS) {
    const c = makeChallenge(s);
    assert.ok(c.chords.length >= 2, s.id);
    assert.equal(c.midis.length, c.bars.length);
  }
});

test('Let It Be : C G Am F, sans répéter le C final', () => {
  const c = makeChallenge(songById('let-it-be'));
  assert.deepEqual(c.chords.map((x) => chordName(x, c.key)), ['C', 'G', 'Am', 'F', 'C', 'G', 'F']);
  assert.deepEqual(c.chords.slice(0, 4).map((x) => romanOf(x, c.key)), ['I', 'V', 'vi', 'IV']);
  const sb = makeChallenge(songById('stand-by-me'));
  assert.deepEqual(sb.chords.map((x) => chordName(x, sb.key)), ['A', 'F♯m', 'D', 'E']);
});

test('accord accepté : enrichi, renversé, mais pas l’autre couleur', () => {
  const am = { root: 9, quality: 'm', bass: 9 };
  assert.ok(same([57, 60, 64], am));
  assert.ok(same([57, 60, 64, 67], am)); // Am7
  assert.ok(same([48, 52, 57], am)); // renversé
  assert.ok(!same([57, 61, 64], am)); // A majeur
  const g7 = { root: 7, quality: '7', bass: 7 };
  assert.ok(!same([55, 59, 62], g7)); // il manque la 7e
});

test('reprise transposée : le premier accord règle la tonalité', () => {
  const c = makeChallenge(songById('let-it-be'));
  const k = offsetFromFirst([50, 54, 57], c.chords[0]); // il joue D au lieu de C
  assert.equal(k, 2);
  const t = transposeChallenge(c, k);
  assert.deepEqual(t.chords.slice(0, 4).map((x) => chordName(x, t.key)), ['D', 'A', 'Bm', 'G']);
  assert.equal(offsetFromFirst([50, 53, 57], c.chords[0]), null); // Dm : pas la bonne couleur
});

test('la boucle au synthé suit le tempo du morceau', async () => {
  const { loopSteps } = await import('../js/challenges.js');
  for (const s of SONGS) {
    const c = makeChallenge(s);
    const total = loopSteps(c).reduce((t, x) => t + x.dur, 0);
    assert.ok(Math.abs(total - (c.bars.length * s.beats * 60) / s.bpm) < 0.01, s.id);
  }
});

test('défi : trouver la maison avant les accords', async () => {
  const { keyAnswer, relativeOf } = await import('../js/challenges.js');
  const cMin = { tonic: 0, mode: 'minor' }, gMaj = { tonic: 7, mode: 'major' };
  assert.deepEqual(relativeOf(cMin), { tonic: 3, mode: 'major' });
  assert.deepEqual(relativeOf(gMaj), { tonic: 4, mode: 'minor' });
  // une note seule : la tonique, celle du relatif, ou rien (il cherche)
  assert.deepEqual(keyAnswer([48], cMin), { kind: 'note' });
  assert.deepEqual(keyAnswer([63], cMin), { kind: 'note', rel: true });
  assert.equal(keyAnswer([50], cMin), null);
  assert.equal(keyAnswer([48, 55], cMin), null);
  // l'accord de la maison, dans n'importe quel renversement
  assert.equal(keyAnswer([60, 63, 67], cMin).kind, 'ok');
  assert.equal(keyAnswer([55, 60, 63], cMin).kind, 'ok');
  assert.deepEqual(keyAnswer([63, 67, 70], cMin), { kind: 'ok', rel: true });
  assert.deepEqual(keyAnswer([64, 67, 71], gMaj), { kind: 'ok', rel: true });
  // la bonne note, la mauvaise couleur
  assert.equal(keyAnswer([60, 64, 67], cMin).kind, 'color');
  // une autre tonalité : de combien serait transposée la reprise
  assert.deepEqual(keyAnswer([62, 65, 69], cMin), { kind: 'other', key: { tonic: 2, mode: 'minor' }, offset: 2 });
  assert.deepEqual(keyAnswer([65, 69, 72], cMin), { kind: 'other', key: { tonic: 5, mode: 'major' }, offset: 2 });
  assert.equal(keyAnswer([59, 62, 65], cMin).kind, 'wrong');
});
