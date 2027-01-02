import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../js/game.js';
import { mergeData, forSync } from '../js/merge.js';

test('Points : du premier coup, série, défi du jour', () => {
  assert.equal(G.roundXp(true, 1), 10);
  assert.equal(G.roundXp(false, 0), 4);
  assert.equal(G.roundXp(true, 3), 12); // série de 3 : petit bonus
  assert.equal(G.roundXp(true, 50), 20); // bonus plafonné
  assert.equal(G.roundXp(true, 1, true), 20); // défi du jour : doublé
});

test('Niveaux : seuils 0, 100, 300, 600', () => {
  assert.equal(G.levelOf(0).n, 1);
  assert.equal(G.levelOf(99).n, 1);
  assert.equal(G.levelOf(100).n, 2);
  assert.equal(G.levelOf(650).n, 4);
  assert.equal(G.levelOf(650).title, 'Apprenti');
  assert.equal(G.titleOf(8), 'Oreille en éveil');
  assert.equal(G.titleOf(35), 'Harmoniste');
  assert.equal(G.titleOf(36), 'Jazzman');
  assert.equal(G.titleOf(80), 'Maestro');
  assert.equal(G.levelOf(200).pct, 50);
});

test('Deux appareils s’additionnent sans compter deux fois', () => {
  const a = G.emptyStats(), b = G.emptyStats();
  G.record(a, '2026-12-29', { xp: 10, clean: true, key: { tonic: 0, mode: 'major' }, combo: 1 });
  G.record(b, '2026-12-29', { xp: 4, clean: false, key: { tonic: 0, mode: 'major' } });
  const tab = { songs: [], stats: { A: a } };
  const phone = { songs: [], stats: { B: b } };
  mergeData(tab, phone);
  mergeData(tab, phone); // deux fois la même synchro : rien ne double
  const agg = G.aggregate(tab.stats);
  assert.equal(agg.xp, 14);
  assert.deepEqual(agg.keys['0M'], { ok: 1, miss: 1 });
  // l'appareil A a avancé depuis : sa version la plus récente gagne
  const a2 = JSON.parse(JSON.stringify(a));
  G.record(a2, '2026-12-30', { xp: 10, clean: true });
  mergeData(phone, { stats: { A: a2 } });
  mergeData(phone, { stats: { A: a } }); // une vieille copie n'efface rien
  assert.equal(G.aggregate(phone.stats).xp, 24);
});

test('Fusion : morceaux, suppressions, parcours, séances', () => {
  const local = {
    songs: [{ id: 's1', title: 'Vieux titre', updated: '2026-12-01' }, { id: 's2', title: 'Gardé', updated: '2026-12-01' }],
    path: { triades: { sessions: 3, best: 70, validated: false } },
    history: [{ day: '2026-12-28', full: false, drills: { triades: { ok: 8 } } }],
    settings: { fr: true, tab: 'learn' },
  };
  const remote = {
    songs: [{ id: 's1', title: 'Nouveau titre', updated: '2026-12-20' }, { id: 's3', title: 'Supprimé' }],
    deleted: { s3: '2026-12-21' },
    path: { triades: { sessions: 2, best: 90, validated: true }, oreille: { sessions: 1, best: 50 } },
    history: [{ day: '2026-12-28', full: true, drills: { oreille: { ok: 5 } } }],
    challenges: { 'let-it-be': { synth: true } },
    settings: { fr: false },
  };
  mergeData(local, remote);
  assert.deepEqual(local.songs.map((s) => s.title).sort(), ['Gardé', 'Nouveau titre']);
  assert.deepEqual(local.path.triades, { sessions: 3, best: 90, validated: true });
  assert.ok(local.path.oreille);
  assert.deepEqual(Object.keys(local.history[0].drills).sort(), ['oreille', 'triades']);
  assert.equal(local.history[0].full, true);
  assert.equal(local.challenges['let-it-be'].synth, true);
  assert.equal(local.settings.fr, true); // les réglages de l'appareil ne bougent pas
  assert.equal(forSync(local).settings.fr, undefined);
});

test('Maîtrise d’une tonalité et tonalités à renforcer', () => {
  assert.equal(G.mastery(undefined), 0);
  assert.equal(G.mastery({ ok: 1, miss: 0 }), 1);
  assert.equal(G.mastery({ ok: 6, miss: 1 }), 2);
  assert.equal(G.mastery({ ok: 30, miss: 1 }), 4);
  const weak = G.weakKeys({ '0M': { ok: 20, miss: 0 }, '11M': { ok: 1, miss: 3 }, '9m': { ok: 2, miss: 2 } });
  assert.deepEqual(weak, [{ tonic: 11, mode: 'major' }, { tonic: 9, mode: 'minor' }]);
});

test('Badges et jours joués', () => {
  const days = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-26', '2026-12-27', '2026-12-28'];
  assert.equal(G.bestRun(days), 4);
  assert.equal(G.goodWeeks(days), 1); // la semaine du lundi 21 compte 6 jours
  const st = G.emptyStats();
  for (let i = 0; i < 10; i++) G.record(st, '2026-12-29', { xp: 12, clean: true, combo: i + 1 });
  const ctx = G.badgeContext({ stats: { A: st }, history: [], path: { triades: { validated: true } }, challenges: {}, songs: [] });
  const got = G.earnedBadges(ctx);
  assert.ok(got.includes('premiers-pas'));
  assert.ok(got.includes('combo10'));
  assert.ok(got.includes('etape1'));
  assert.ok(got.includes('objectif10') === false);
  assert.ok(G.BADGES.every((b) => b.id && b.title && b.desc));
});

test('Défi du jour : le même toute la journée, une étape déjà ouverte', () => {
  const path = { triades: { sessions: 2 }, majeures: { sessions: 1 }, degres: { sessions: 1 } };
  const a = G.dailyChallenge('2026-12-29', path);
  assert.deepEqual(a, G.dailyChallenge('2026-12-29', path));
  assert.ok(Object.keys(path).includes(a.id));
  assert.equal(a.rounds, 5);
  const ids = new Set(Array.from({ length: 20 }, (_, i) => G.dailyChallenge('2027-01-' + String(i + 1).padStart(2, '0'), path).id));
  assert.ok(ids.size >= 2); // ça change d'un jour à l'autre
});

import { sessionPlan, startStep, makeRound, stepById } from '../js/path.js';
import { SONGS } from '../js/challenges.js';

test('Révision ciblée : l’exercice et les tonalités où il se trompe', () => {
  const st = G.emptyStats();
  const B = { tonic: 11, mode: 'major' }, C = { tonic: 0, mode: 'major' }, Eb = { tonic: 3, mode: 'major' };
  for (let i = 0; i < 3; i++) G.record(st, 'd', { clean: false, key: B, step: 'degres' });
  G.record(st, 'd', { clean: true, key: B, step: 'degres' });
  G.record(st, 'd', { clean: false, key: Eb, step: 'degres' });
  G.record(st, 'd', { clean: false, key: Eb, step: 'degres' });
  for (let i = 0; i < 10; i++) G.record(st, 'd', { clean: true, key: C, step: 'degres' });
  G.record(st, 'd', { clean: false, key: C, step: 'triades' }); // une seule erreur : pas assez pour cibler
  const agg = G.aggregate({ A: st });
  const progress = { degres: { sessions: 2, validated: true }, triades: { sessions: 1 } };
  const t = G.targetedReview(agg.items, progress, 'suites');
  assert.equal(t.id, 'degres');
  assert.deepEqual(t.focus, [{ tonic: 3, mode: 'major' }, { tonic: 11, mode: 'major' }]); // Mi♭ (0 sur 2) avant Si (1 sur 4)
  // l'étape en cours n'est pas « révisée » : elle est déjà dans la séance
  assert.equal(G.targetedReview(agg.items, progress, 'degres'), null);
  // la séance prend la révision ciblée en premier
  assert.equal(sessionPlan(progress, Math.random, t)[0].focus.length, 2);
  // et les exercices ne tirent que ces tonalités
  const ctx = startStep(stepById('degres'), 5, Math.random, t.focus);
  for (let i = 0; i < 20; i++) assert.ok([3, 11].includes(makeRound(stepById('degres'), ctx).key.tonic));
  // un seul ton ciblé : un deuxième est ajouté pour les exercices qui changent de tonalité
  const c1 = startStep(stepById('suites'), 5, Math.random, [B]);
  const tonics = new Set(Array.from({ length: 30 }, () => makeRound(stepById('suites'), c1).key.tonic));
  assert.ok(tonics.has(11) && tonics.size === 2);
});

test('Du parcours aux morceaux : chaque morceau a son étape', () => {
  const at = (id) => G.songStep(SONGS.find((s) => s.id === id));
  assert.equal(at('twist-and-shout'), 'fonctions');
  assert.equal(at('let-it-be'), 'quatre');
  assert.equal(at('someone-like-you'), 'basse');
  assert.equal(at('bruno'), 'mineur');
  assert.equal(at('creep'), 'defis');
  assert.ok(G.songsForStep('quatre').length >= 8);
  assert.equal(G.songReady('let-it-be', { quatre: { validated: true } }), true);
  assert.equal(G.songReady('let-it-be', {}), false);
  // rien de validé : le plus proche à débloquer ; I-IV-V validé : un morceau prêt
  assert.equal(G.nextSong({}, {}).id, 'twist-and-shout');
  assert.equal(G.nextSong({ fonctions: { validated: true } }, { 'twist-and-shout': { synth: true } }).id !== 'twist-and-shout', true);
});
