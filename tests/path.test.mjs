import test from 'node:test';
import assert from 'node:assert/strict';
import { STEPS, stepById, currentStep, sessionPlan, isPass, startStep, makeRound, smooth, scaleNote, checkChord, poolSize } from '../js/path.js';
import { chordName } from '../js/theory.js';
import { voice } from '../js/jazz.js';

const seq = (...vals) => { let i = 0; return () => vals[i++ % vals.length]; };

test('chaque étape produit des exercices jouables', () => {
  for (const s of STEPS.filter((x) => x.kind !== 'drills')) {
    const ctx = startStep(s, 5);
    let last = null;
    for (let i = 0; i < 30; i++) {
      const r = makeRound(s, ctx, Math.random, last);
      assert.ok(r && r.key, s.id);
      if (r.target) assert.ok(checkChord(r.midis, r), s.id + ' : la réponse se valide');
      last = r;
    }
  }
});

test('parcours : étape en cours, révision, validation à 80 %', () => {
  assert.equal(currentStep({}).id, 'triades');
  assert.equal(currentStep({ triades: { validated: true } }).id, 'oreille');
  assert.deepEqual(sessionPlan({}), [{ id: 'triades' }]);
  const p = sessionPlan({ triades: { validated: true } });
  assert.deepEqual(p, [{ id: 'motif', rounds: 4, warm: true }, { id: 'triades', rounds: 4, review: true, inv: true }, { id: 'oreille' }]);
  const all = Object.fromEntries(STEPS.map((s) => [s.id, { validated: true }]));
  assert.deepEqual(sessionPlan(all, () => 0).map((x) => x.id), ['motif', 'triades', 'tension', 'tour', 'mystere']);
  assert.ok(isPass(8, 10) && !isPass(7, 10) && isPass(5, 6) && !isPass(4, 6));
  assert.equal(poolSize(0), 3); assert.equal(poolSize(9), 12);
});

test('degrés : le vi de Sol majeur, c’est Em', () => {
  const s = stepById('degres');
  // tonalité : 2e du cercle (Sol), degré : vi (6e de la liste)
  const r = makeRound(s, startStep(s, 0), seq(0.4, 5.5 / 7));
  assert.equal(r.roman, 'vi');
  assert.equal(chordName(r.target, r.key), 'Em');
  assert.ok(checkChord([52, 55, 59], r));
  assert.ok(!checkChord([55, 59, 62], r)); // G, le I
});

test('mineur : le V est majeur (E en La mineur)', () => {
  const s = stepById('mineur');
  const r = makeRound(s, startStep(s, 0), seq(0, 2.5 / 7));
  assert.equal(r.roman, 'V');
  assert.equal(chordName(r.target, r.key), 'E');
});

test('gamme mineure harmonique : La, puis Sol♯ en 7e note', () => {
  const s = stepById('mineures');
  const r = makeRound(s, startStep(s, 0), seq(0.2, 0));
  assert.equal(r.big, 'A mineur harmonique');
  assert.deepEqual(r.names, ['A', 'B', 'C', 'D', 'E', 'F', 'G♯', 'A']);
  assert.equal(scaleNote(57, r, 0), 'next');
  assert.equal(scaleNote(57, r, 1), 'same');
  assert.equal(scaleNote(67, r, 6), 'wrong'); // Sol naturel
  assert.equal(scaleNote(68, r, 6), 'next');
});

test('oreille : choix et réponse cohérents', () => {
  const s = stepById('fonctions');
  const ctx = startStep(s, 0, () => 0); // Do majeur
  const r = makeRound(s, ctx, seq(0.5));
  assert.equal(r.answer, 'IV');
  assert.equal(chordName(r.target, r.key), 'F');
  assert.deepEqual(r.choices.map((c) => c.id), ['I', 'IV', 'V']);
});

test('enchaîner : C → F en gardant le Do, pas en sautant', () => {
  const c = [48, 60, 64, 67];
  assert.ok(smooth([53, 60, 65, 69], c)); // C E G → C F A
  assert.ok(!smooth([53, 65, 69, 72], c)); // F A C plus haut : saut
  assert.ok(smooth(voice({ root: 5, quality: 'maj', bass: 5 }, [60, 64, 67]), c));
});

test('suites en degrés : V – vi – IV, puis la même ailleurs', async () => {
  const { stepById, startStep, makeRound } = await import('../js/path.js');
  const s = stepById('suites');
  const ctx = startStep(s, 0);
  const a = makeRound(s, ctx, seq(1.5 / 10, 0)); // 2e suite, Do
  assert.deepEqual(a.romans, ['V', 'vi', 'IV']);
  assert.deepEqual(a.chords.map((c) => chordName(c, a.key)), ['G', 'Am', 'F']);
  const b = makeRound(s, ctx, seq(0.5), a);
  assert.ok(b.second);
  assert.deepEqual(b.romans, a.romans);
  assert.notEqual(b.key.tonic, a.key.tonic);
  const c = makeRound(s, ctx, Math.random, b);
  assert.ok(!c.second);
});

test('à l’envers : une seule bonne réponse, présente parmi les choix', async () => {
  const P = await import('../js/path.js');
  for (const st of P.STEPS.filter(P.canReverse)) {
    const ctx = P.startStep(st, 3);
    let last = null;
    for (let i = 0; i < 25; i++) {
      const r = P.makeReverse(st, ctx, Math.random, last);
      const ids = r.choices.map((c) => c.id);
      assert.equal(new Set(ids).size, ids.length, st.id + ' : choix distincts');
      assert.ok(ids.includes(r.answer), st.id);
      assert.equal(new Set(r.choices.map((c) => c.label)).size, ids.length, st.id + ' : libellés distincts');
      last = r;
    }
  }
  const plan = P.sessionPlan({ triades: { validated: true } }, () => 0);
  assert.deepEqual(plan[1], { id: 'triades', rounds: 4, review: true, inv: true });
});

test('gammes majeures, relatives, homonymes, transposition', async () => {
  const P = await import('../js/path.js');
  const maj = P.makeRound(P.stepById('majeures'), P.startStep(P.stepById('majeures'), 9), seq(4.5 / 12)); // Si♭ (5e du cercle)
  assert.equal(maj.big, 'B♭ majeur');
  assert.deepEqual(maj.names, ['B♭', 'C', 'D', 'E♭', 'F', 'G', 'A', 'B♭']);
  const rel = P.stepById('relatives');
  // depuis Sol majeur (2e du cercle), relative
  const r = P.makeRound(rel, P.startStep(rel, 0), seq(0.2, 0.3, 0.4));
  assert.equal(r.big, 'Relative mineure de G majeur');
  assert.deepEqual(r.names, ['E', 'F♯', 'G', 'A', 'B', 'C', 'D', 'E']);
  // homonyme de La mineur → La majeur
  const h = P.makeRound(rel, P.startStep(rel, 0), seq(0.7, 0.9, 0));
  assert.equal(h.big, 'Homonyme majeure de A mineur');
  assert.equal(h.names[2], 'C♯');
  const t = P.makeRound(P.stepById('transposer'), P.startStep(P.stepById('transposer'), 0), seq(0, 0, 0.5));
  assert.notEqual(t.key.tonic, t.source.key.tonic);
  assert.equal(t.pcs.length, t.source.midis.length);
  // mêmes écarts entre les notes
  const gaps = (xs) => xs.slice(1).map((x, i) => x - xs[i]);
  assert.deepEqual(gaps(t.midis), gaps(t.source.midis));
  assert.ok(!P.canReverse(rel) && P.canReverse(P.stepById('majeures')));
});

test('mélodie en degrés et basse', async () => {
  const P = await import('../js/path.js');
  const m = P.stepById('melodie');
  const ctx = P.startStep(m, 0, () => 0); // Do majeur
  const r = P.makeRound(m, ctx, seq(0.5)); // degrés 1 3 5 → le 3
  assert.equal(r.degree, 3);
  assert.equal(r.name, 'E');
  assert.deepEqual(r.resolve.map((x) => x.midis[0] % 12), [4, 2, 0]);
  const r5 = P.makeRound(m, P.startStep(m, 2, () => 0), seq(0.6));
  assert.equal(r5.degree, 5);
  assert.deepEqual(r5.resolve.map((x) => x.midis[0] % 12), [7, 9, 11, 0]);
  const b = P.stepById('basse');
  const rb = P.makeRound(b, P.startStep(b, 0), seq(0, 0));
  assert.deepEqual(rb.names, ['C', 'G', 'A', 'F']);
  assert.equal(rb.why, 'degrés 1 – 5 – 6 – 4');
  const inv = P.makeRound(b, P.startStep(b, 2), seq(6 / 10, 0));
  assert.deepEqual(inv.names, ['C', 'B', 'A', 'F']);
});

test('échauffement : le motif des accords, en majeur et en mineur', async () => {
  const P = await import('../js/path.js');
  const st = P.stepById('motif');
  assert.equal(st.kind, 'degree');
  assert.ok(!P.STEPS.includes(st)); // hors parcours
  const ctx = P.startStep(st, 9);
  const modes = new Set();
  let last = null;
  for (let i = 0; i < 60; i++) { const r = P.makeRound(st, ctx, Math.random, last); modes.add(r.key.mode); assert.ok(r.roman && r.target); last = r; }
  assert.deepEqual([...modes].sort(), ['major', 'minor']);
});

test('le tour du cercle : des cases voisines, des positions qui ne sautent pas', async () => {
  const { circleRound } = await import('../js/path.js');
  const { pc } = await import('../js/theory.js');
  let seed = 7; const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 40; i++) {
    const r = circleRound(rng, 3, null, null, [], null); // sans sens imposé : la règle des 2 demi-tons
    assert.equal(r.chords.length, 6);
    for (let k = 1; k < 6; k++) {
      const a = r.chords[k - 1], b = r.chords[k];
      const step = pc(b.root - a.root);
      const neighbour = (a.quality === b.quality && (step === 7 || step === 5))
        || (a.quality === 'maj' && b.quality === 'm' && step === 9) || (a.quality === 'm' && b.quality === 'maj' && step === 3);
      assert.ok(neighbour, JSON.stringify([a, b]));
      // la position proposée ne saute pas
      const up = (v) => v.slice(1);
      assert.ok(up(r.midis[k]).every((n) => up(r.midis[k - 1]).some((m) => Math.abs(m - n) <= 2)), JSON.stringify([r.midis[k - 1], r.midis[k]]));
    }
  }
});

test('le tour du cercle : le chemin de mon morceau', async () => {
  const { circleRound, songPaths } = await import('../js/path.js');
  const song = { id: 's1', title: 'Bruno', key: { tonic: 0, mode: 'minor' }, sections: [
    { name: 'Intro', chords: [{ root: 8, quality: 'maj' }, { root: 8, quality: 'maj' }, { root: 11, quality: 'dim', bass: 5 }, { root: 7, quality: 'maj', bass: 11 }, { root: 0, quality: 'm' }] },
    { name: 'Vide', chords: [{ root: 0, quality: 'm' }] },
  ] };
  const paths = songPaths([song]);
  assert.equal(paths.length, 1);
  assert.equal(paths[0].title, 'Bruno · Intro');
  assert.equal(paths[0].chords.length, 4); // le La♭ répété ne compte qu'une fois
  const r = circleRound(() => 0.1, 0, 'song', null, paths);
  assert.equal(r.circleKind, 'song');
  assert.equal(r.chords[0].root, 8);
  const again = circleRound(() => 0.1, 0, 'song', { song: r.song, start: r.start }, paths);
  assert.notEqual(again.start, r.start);
  assert.equal(again.chords.length, 4);
});

test('sans sauter : tout d’une main, la note grave compte aussi', () => {
  assert.ok(smooth([59, 62, 65], [60, 65, 68])); // Fm (Do Fa La♭) → B° (Si Ré Fa), une main
  assert.ok(smooth([41, 59, 62, 65], [41, 60, 65, 68])); // même chose avec une basse Fa à la main gauche
  assert.ok(!smooth([71, 74, 77], [60, 65, 68])); // B° une octave plus haut : saut
});

test('le tour du cercle en montant (ou en descendant) : des positions possibles à chaque pas', async () => {
  const { circleRound, withDir, goes } = await import('../js/path.js');
  let seed = 11; const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 30; i++) {
    for (const dir of ['up', 'down']) {
      const r = withDir(circleRound(rng, 3), dir);
      assert.equal(r.dir, dir);
      for (let k = 1; k < r.chords.length; k++) {
        assert.ok(goes(r.midis[k], r.midis[k - 1], dir), dir + ' ' + JSON.stringify([r.midis[k - 1], r.midis[k]]));
        assert.ok(smooth(r.midis[k], r.midis[k - 1], 4), JSON.stringify([r.midis[k - 1], r.midis[k]]));
      }
    }
  }
  // Do → Sol en montant : Do Mi Sol → Ré Sol Si passe, Si Ré Sol (plus bas) non
  assert.ok(goes([62, 67, 71], [60, 64, 67], 'up'));
  assert.ok(!goes([59, 62, 67], [60, 64, 67], 'up'));
});
