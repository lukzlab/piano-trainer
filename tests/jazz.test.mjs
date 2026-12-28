import test from 'node:test';
import assert from 'node:assert/strict';
import { chordName } from '../js/theory.js';
import { jazzify, voice, voiceAll, matches } from '../js/jazz.js';

const K = (tonic, mode = 'major') => ({ tonic, mode });
const ch = (root, quality) => ({ root, quality, bass: root });
const POP = [ch(0, 'maj'), ch(7, 'maj'), ch(9, 'm'), ch(5, 'maj')]; // C G Am F
const show = (items, key) => items.map((it) => it.name || chordName(it.ch, key)).join(' ');

test('palier 0 : la grille ne change pas', () => {
  assert.equal(show(jazzify(POP, K(0), 0), K(0)), 'C G Am F');
});

test('palier 1 : les septièmes du ton', () => {
  const items = jazzify(POP, K(0), 1);
  assert.equal(show(items, K(0)), 'CM7 G7 Am7 FM7');
  assert.match(items[0].why, /7e majeure \(B\)/);
  assert.equal(show(jazzify([ch(11, 'dim'), ch(4, 'm')], K(0), 1), K(0)), 'Bø7 Em7');
});

test('palier 2 : couleurs, sans sortir de la gamme', () => {
  assert.equal(show(jazzify(POP, K(0), 2), K(0)), 'C6/9 G13 Am9 FM9');
  // iii : la 9e (F♯) sortirait de Do majeur → reste m7
  assert.equal(show(jazzify([ch(4, 'm'), ch(9, 'm')], K(0), 2), K(0)), 'Em7 Am9');
  // Les feuilles mortes en sol mineur : la dominante vers un mineur prend la 9e mineure
  const al = [ch(0, 'm7'), ch(5, '7'), ch(10, 'M7'), ch(3, 'M7'), ch(9, 'm7b5'), ch(2, '7'), ch(7, 'm')];
  assert.equal(show(jazzify(al, K(7, 'minor'), 2), K(7, 'minor')), 'Cm9 F13 B♭M9 E♭M9 Aø7 D7♭9 Gm9');
});

test('palier 3 : dominantes secondaires, ii–V et retour au début', () => {
  const items = jazzify(POP, K(0), 3);
  assert.equal(show(items, K(0)), 'C6/9 D9 G13 E7♭9 Am9 C9 FM9 Dm7 G13');
  assert.deepEqual(items.map((i) => i.kind), ['enrichi', 'ajout', 'enrichi', 'ajout', 'enrichi', 'ajout', 'enrichi', 'retour', 'retour']);
  // les durées restent celles de la grille : 4 accords × 2 temps
  assert.equal(items.reduce((s, i) => s + i.dur, 0), 8);
  // pas de dominante ajoutée si elle est déjà là
  assert.equal(show(jazzify([ch(2, 'm7'), ch(7, '7'), ch(0, 'M7')], K(0), 3), K(0)), 'Dm9 G13 C6/9');
});

test('palier 4 : substitution tritonique, écrite juste', () => {
  const items = jazzify(POP, K(0), 4);
  assert.equal(show(items, K(0)), 'C6/9 A♭9 G13 B♭9 Am9 G♭9 FM9 Dm7 D♭9');
  const gb = items.find((i) => i.name === 'G♭9');
  assert.match(gb.why, /remplace C9 : même triton \(E–B♭\)/);
});

test('voicings : basse à gauche, main droite liée', () => {
  const v = voice(ch(0, 'M7'));
  assert.equal(v[0], 48);
  assert.deepEqual(v.slice(1).map((n) => n % 12).sort((a, b) => a - b), [4, 7, 11]);
  const [dm7, g7, cm7] = voiceAll([ch(2, 'm7'), ch(7, '7'), ch(0, 'M7')]);
  const move = (a, b) => a.slice(1).reduce((s, n) => s + Math.min(...b.slice(1).map((m) => Math.abs(m - n))), 0);
  assert.ok(move(dm7, g7) <= 6, 'ii → V bouge à peine');
  assert.ok(move(g7, cm7) <= 6, 'V → I bouge à peine');
});

test('reconnaître la cible jouée à la manière d’un pianiste', () => {
  const g13 = ch(7, '13');
  assert.equal(matches([41, 47, 52], g13), true, 'F B E : 7e, tierce, 13e, sans fondamentale');
  assert.equal(matches([41, 47, 48], g13), false, 'C est une fausse note');
  assert.equal(matches([48, 52, 55], ch(0, 'M7')), false, 'C E G : il manque la 7e');
  assert.equal(matches([43, 52, 55, 59], ch(0, 'M7')), true, 'renversement de CM7');
});

test('les substitutions s’écrivent comme un pianiste les écrit', () => {
  const al = [ch(0, 'm7'), ch(5, '7'), ch(10, 'M7'), ch(4, 'm7b5'), ch(10, '7'), ch(3, 'M7')];
  const items = jazzify(al, K(7, 'minor'), 4);
  const names = items.map((it) => it.name).filter(Boolean);
  assert.ok(names.includes('B9'), 'F7 → B9, pas C♭9 : ' + names);
  assert.ok(names.includes('E9'), 'B♭7 → E9, pas F♭9 : ' + names);
});
