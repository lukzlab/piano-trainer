import test from 'node:test';
import assert from 'node:assert/strict';
import { activityOfDay, improRound, improReport, improPcs, improQuery, stylesFor, earMirror, earGauge, earQuery } from '../js/free.js';

test('un jour l’oreille, le lendemain l’impro', () => {
  const a = activityOfDay('2026-12-31'), b = activityOfDay('2027-01-01'), c = activityOfDay('2027-01-02');
  assert.notEqual(a, b);
  assert.equal(a, c);
  assert.ok(['ear', 'impro'].includes(a));
});

test('tirage d’impro : ballades d’abord, blues et funk ensuite', () => {
  assert.deepEqual(stylesFor(0).map((s) => s.id), ['ballad', 'minor']);
  assert.equal(stylesFor(3).length, 4);
  let seed = 1;
  const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 30; i++) {
    const r = improRound(rng, 0);
    assert.ok(['ballad', 'minor'].includes(r.style));
    assert.match(improQuery(r), /backing track/);
  }
  const r = { style: 'ballad', tonic: 0 };
  for (let i = 0; i < 20; i++) assert.notDeepEqual(improRound(rng, 9, r), r);
});

test('bilan d’impro en La mineur', () => {
  const r = { style: 'minor', tonic: 9 };
  assert.deepEqual(improPcs(r), [9, 11, 0, 2, 4, 5, 7]);
  // que des La et des Mi, plus quelques Fa♯ hors gamme
  const notes = [...Array(20).fill(69), ...Array(10).fill(64), ...Array(10).fill(66)];
  const rep = improReport(notes, r);
  assert.equal(rep.total, 40);
  assert.equal(rep.inPct, 75);
  assert.equal(rep.top[0].deg, 'la tonique');
  assert.ok(rep.never.includes(0)); // Do, la tierce, jamais jouée
  assert.ok(rep.tips.some((t) => /tierce \(Do\)/.test(t)), rep.tips.join(' | '));
  assert.ok(rep.tips.some((t) => /La/.test(t)));
});

test('bilan trop court : un seul conseil', () => {
  const rep = improReport([60, 62, 64], { style: 'ballad', tonic: 0 });
  assert.equal(rep.tips.length, 1);
  assert.equal(rep.inPct, 100);
});

test('miroir de l’oreille et jauge sans réponse', () => {
  assert.equal(earMirror([60, 62]), null);
  // Sol majeur : Sol La Si Do Ré Mi Fa♯, la basse sur Sol
  const m = earMirror([43, 67, 69, 71, 72, 74, 76, 78, 67, 43, 71, 74]);
  assert.deepEqual(m.key, { tonic: 7, mode: 'major' });
  assert.equal(earGauge([60, 62, 64, 65, 67, 69, 71]), 7);
  assert.equal(earGauge([60, 60, 60]), 1);
  assert.equal(earGauge([60, 62, 64, 61]), 3); // Do♯ casse la série de Do, mais Ré Mi Do♯ vont avec La majeur
  assert.equal(typeof earQuery(() => 0.5, 0), 'string');
});

test('degré des basses', async () => {
  const { bassDegree } = await import('../js/free.js');
  assert.equal(bassDegree(5, { tonic: 0, mode: 'major' }), 'IV');
  assert.equal(bassDegree(8, { tonic: 0, mode: 'minor' }), '♭VI');
});

test('oreille : version originale, tutos repérés', async () => {
  const { earQuery, SHOWS_ANSWER, EAR_SONGS } = await import('../js/free.js');
  const q = earQuery(() => 0, 0);
  assert.match(q, /official audio$/);
  assert.notEqual(earQuery(() => 0, 0, q), q === earQuery(() => 0, 0, q) ? null : q);
  assert.ok(EAR_SONGS.length > 30);
  for (const t of ['Master 5 Hit Songs Today with Just 4 Piano Chords', 'Rush E | SLOW Piano Tutorial', 'Megalovania EASY Piano Tutorial', 'Adele - Skyfall - Piano Cover + Sheet Music', '4 Easy Songs For Beginners (Piano Tutorial)'])
    assert.ok(SHOWS_ANSWER.test(t), t);
  for (const t of ['Adele - Someone Like You (Official Audio)', 'Stromae - Papaoutai (Official Video)', 'Zaz - Je veux (Clip officiel)'])
    assert.ok(!SHOWS_ANSWER.test(t), t);
});

test('basses qui piègent et compilations', async () => {
  const { bassHint, EAR_HIDE } = await import('../js/free.js');
  const { spell, pc } = await import('../js/theory.js');
  const A = { tonic: 9, mode: 'major' }, sp = (p) => spell(pc(p), A, true);
  assert.match(bassHint(8, A, sp), /Mi\/Sol♯/); // Sol♯ en La majeur : Mi/Sol♯
  assert.match(bassHint(1, A, sp), /La\/Do♯/);
  assert.equal(bassHint(11, A, sp), null); // Si, le II : rien à signaler
  assert.ok(EAR_HIDE.test('Pop Music 2025 - Top Pop Songs 2025 - Billboard Top 100'));
  assert.ok(EAR_HIDE.test('Rush E | SLOW Piano Tutorial'));
  assert.ok(!EAR_HIDE.test('Harry Styles - As It Was (Official Audio)'));
});

test('basse sur le ♭VII en mineur : Hello (Fa mineur)', async () => {
  const { bassHint } = await import('../js/free.js');
  const { spell, pc } = await import('../js/theory.js');
  const Fm = { tonic: 5, mode: 'minor' }, sp = (p) => spell(pc(p), Fm, true);
  const h = bassHint(3, Fm, sp);
  assert.match(h, /La♭\/Mi♭/);
  assert.doesNotMatch(h, /emprunté/);
  assert.match(bassHint(3, { tonic: 5, mode: 'major' }, sp), /emprunté/);
});

test('impro : la tonalité écrite dans le titre de la vidéo', async () => {
  const { titleKey, fitRound } = await import('../js/free.js');
  assert.deepEqual(titleKey('A MINOR MELANCHOLIC Guitar Lab Tracks'), { tonic: 9, mode: 'minor' });
  assert.deepEqual(titleKey('Sad Piano Backing Track in Em'), { tonic: 4, mode: 'minor' });
  assert.deepEqual(titleKey('Ballad Backing Track F# Major'), { tonic: 6, mode: 'major' });
  assert.deepEqual(titleKey('Emotional backing track (Bb minor)'), { tonic: 10, mode: 'minor' });
  assert.deepEqual(titleKey('Slow blues in A'), { tonic: 9, mode: null });
  assert.deepEqual(titleKey('Fond musical La mineur'), { tonic: 9, mode: 'minor' });
  assert.equal(titleKey('I Am Yours - piano backing track'), null);
  assert.equal(titleKey('Relaxing piano music'), null);
  assert.deepEqual(fitRound({ style: 'minor', tonic: 4 }, 'A MINOR MELANCHOLIC'), { style: 'minor', tonic: 9 });
  assert.deepEqual(fitRound({ style: 'blues', tonic: 4 }, 'Slow blues in A'), { style: 'blues', tonic: 9 });
  assert.deepEqual(fitRound({ style: 'minor', tonic: 4 }, 'Pop ballad C major'), { style: 'ballad', tonic: 0 });
  assert.equal(fitRound({ style: 'minor', tonic: 4 }, 'Sad backing track E minor'), null);
});
