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
  const first = c.chords.slice(c.parts[0].from, c.parts[0].to);
  assert.deepEqual(first.map((x) => chordName(x, c.key)), ['C', 'G', 'Am', 'F', 'C', 'G', 'F']);
  const chorus = c.chords.slice(c.parts[1].from, c.parts[1].to);
  assert.equal(c.parts[1].name, 'Refrain');
  assert.deepEqual(chorus.map((x) => chordName(x, c.key)), ['Am', 'G', 'F', 'C', 'G', 'F', 'C']);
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

test('défi : la jauge des notes dans la gamme', async () => {
  const { scaleFit } = await import('../js/challenges.js');
  const db = { tonic: 1, mode: 'major' };
  assert.equal(scaleFit([], db), 0);
  assert.equal(scaleFit([61, 63, 65, 66, 68, 70, 72, 73], db), 1); // les 7 notes de Ré♭, d'affilée
  assert.equal(scaleFit([61, 61, 61, 73], db), 1 / 7); // la même note répétée : une seule
  assert.equal(scaleFit([61, 63, 65, 66, 68, 70, 72, 62], db), 0); // la dernière sort de la gamme : zéro
  assert.equal(scaleFit([61, 63, 62, 65, 66, 68], db), 3 / 7); // seule la série après la fausse note compte
  assert.equal(scaleFit([70, 72, 73], { tonic: 10, mode: 'minor' }), 3 / 7); // le relatif : même gamme
});

test('défi : la maison proposée, puis jugée', async () => {
  const { homeOf, judgeHome } = await import('../js/challenges.js');
  const cMin = { tonic: 0, mode: 'minor' };
  assert.deepEqual(homeOf([60, 63, 67]), { tonic: 0, mode: 'minor' });
  assert.deepEqual(homeOf([55, 60, 64]), { tonic: 0, mode: 'major' });
  assert.equal(homeOf([60, 64]), null);
  assert.equal(homeOf([59, 62, 65]), null);
  assert.deepEqual(judgeHome({ tonic: 0, mode: 'minor' }, cMin), { kind: 'ok' });
  assert.deepEqual(judgeHome({ tonic: 3, mode: 'major' }, cMin), { kind: 'ok', rel: true });
  assert.deepEqual(judgeHome({ tonic: 0, mode: 'major' }, cMin), { kind: 'color', offset: 9 });
  assert.deepEqual(judgeHome({ tonic: 2, mode: 'minor' }, cMin), { kind: 'other', offset: 2 });
  assert.deepEqual(judgeHome({ tonic: 5, mode: 'major' }, cMin), { kind: 'other', offset: 2 });
});

test('défi en parties : intro, couplet, refrain, et la basse des renversements', async () => {
  const { loopSteps } = await import('../js/challenges.js');
  const h = makeChallenge(songById('hallelujah'));
  assert.deepEqual(h.parts.map((p) => p.name), ['Intro', 'Couplet', 'Refrain']);
  assert.ok(h.chords.every((c, i) => h.parts[c.part].from <= i && i < h.parts[c.part].to));
  assert.ok(h.chords.some((c) => chordName(c, h.key) === 'E7')); // la dominante secondaire
  // la boucle d'une partie ne joue que ses mesures
  const steps = loopSteps(h, 0).reduce((t, x) => t + x.dur, 0);
  assert.ok(Math.abs(steps - (4 * 3 * 60) / 56) < 0.01);
  // Canon : A/C♯ demande Do♯ à la basse
  const cn = makeChallenge(songById('canon'));
  const ac = cn.chords.find((c) => c.root === 9 && c.bass === 1);
  assert.ok(ac && ac.part === 1);
  assert.ok(same([49, 57, 64], ac)); // Do♯ en bas
  assert.ok(!same([45, 49, 52], ac)); // La en bas : pas le renversement demandé
  // transposé, chaque accord garde sa partie
  const t = transposeChallenge(cn, 2);
  assert.deepEqual(t.chords.map((c) => c.part), cn.chords.map((c) => c.part));
});
