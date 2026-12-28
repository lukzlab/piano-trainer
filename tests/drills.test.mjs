import test from 'node:test';
import assert from 'node:assert/strict';
import { tensionRound, checkTension, PROGRESSIONS, transpose, tourTonic, progressionFromSong, pickProgression,
  mysteryKey, mysteryRound, checkMystery, streak, lastDays, dayOf } from '../js/drills.js';
import { chordName } from '../js/theory.js';

// Hasard reproductible
const seq = (...vals) => { let i = 0; return () => vals[i++ % vals.length]; };

test('Résous la tension : B°7/F en Do mineur se résout sur Do mineur', () => {
  // tonique 0 (Do), mineur, 3e habit (V7♭9 sans fondamentale)
  const r = tensionRound(seq(0, 0.1, 0.6));
  assert.equal(r.key.mode, 'minor');
  assert.equal(chordName(r.dom, r.key), 'B°7/F');
  const upper = r.domMidis.slice(1); // B D A♭ autour du do central
  // résolution par demi-tons : Si→Do, Ré→Do ou Mi♭, La♭→Sol, avec Do grave
  const res = upper.map((n) => ({ 11: n + 1, 2: n + 1, 8: n - 1 }[n % 12]));
  const c = checkTension([36, ...res], r);
  assert.deepEqual(c, { ok: true, smooth: true });
  // Do mineur joué loin, en sautant : juste mais pas lié
  assert.deepEqual(checkTension([36, 72, 75, 79], r), { ok: true, smooth: false });
  // Do majeur : faux
  assert.equal(checkTension([60, 64, 67], r).ok, false);
});

test('Le tour des 12 : l’intro de Bruno en Ré mineur', () => {
  const bruno = PROGRESSIONS.find((p) => p.id === 'bruno');
  const t = transpose(bruno, 2);
  assert.deepEqual(t.chords.map((c) => chordName(c, t.key)), ['B♭', 'A7', 'Dm']);
  assert.equal(tourTonic(0, 1), 7); // un cran sur le cercle : Do → Sol
  assert.equal(tourTonic(2, 12), 2); // 12 crans : retour au départ
});

test('Le tour des 12 : une suite tirée d’un de tes morceaux', () => {
  const song = { id: 's1', title: 'Bruno', key: { tonic: 0, mode: 'minor' }, sections: [{ name: 'Intro', chords: [
    { root: 8, quality: 'maj', bass: 8 }, { root: 8, quality: 'maj', bass: 8 },
    { root: 11, quality: 'dim', bass: 5 }, { root: 0, quality: 'm', bass: 0 }] }] };
  const p = progressionFromSong(song);
  assert.equal(p.chords.length, 3); // les deux La♭ de suite comptent pour un
  const t = transpose(p, 7);
  assert.deepEqual(t.chords.map((c) => chordName(c, t.key)), ['E♭', 'F♯°/C', 'Gm']);
  assert.equal(pickProgression([song], 1).id, 'song:s1');
  assert.equal(pickProgression([song], 0).id, 'bruno');
  assert.equal(pickProgression([], 1).id, 'bruno');
});

test('Degré mystère : la cadence, puis un accord à retrouver', () => {
  const { key, cadence } = mysteryKey(seq(0.25, 0.9)); // Mi♭ majeur
  assert.deepEqual(key, { tonic: 3, mode: 'major' });
  assert.equal(cadence.length, 4);
  const r = mysteryRound(key, seq(0.9)); // 6e degré : Do mineur (vi de Mi♭ majeur)
  assert.equal(r.roman, 'vi');
  assert.equal(checkMystery([48, 51, 55], r), true);
  assert.equal(checkMystery([48, 52, 55], r), false);
  // jamais deux fois le même degré de suite
  const again = mysteryRound(key, seq(0.9, 0.9, 0.1), r);
  assert.notEqual(again.off, r.off);
});

test('Régularité : jours d’affilée et 14 derniers jours', () => {
  const today = new Date(2026, 11, 28);
  const h = [
    { day: '2026-12-25', full: true }, { day: '2026-12-26', full: true },
    { day: '2026-12-27', full: true }, { day: '2026-12-28', full: false },
  ];
  assert.equal(streak(h, today), 3); // aujourd'hui pas fini : on compte jusqu'à hier
  assert.equal(streak([...h, { day: '2026-12-28', full: true }], today), 4);
  assert.equal(streak([{ day: '2026-12-20', full: true }], today), 0);
  const days = lastDays(h, today);
  assert.equal(days.length, 14);
  assert.deepEqual(days.slice(-4).map((d) => d.state), ['full', 'full', 'full', 'some']);
  assert.equal(dayOf(today), '2026-12-28');
});
