import test from 'node:test';
import assert from 'node:assert/strict';
import { memoEntries, searchMemo } from '../js/memo.js';

test('le mémo se construit et se cherche sans accents', () => {
  const e = memoEntries(false);
  assert.ok(e.length > 15);
  const maj = e.find((x) => x.id === 'gamme-majeure');
  assert.ok(maj.html.includes('B♭ C D E♭ F G A'));
  assert.ok(maj.html.includes('F♯ G♯ A♯ B C♯ D♯ E♯'));
  assert.deepEqual(searchMemo(e, 'cadence rompue').map((x) => x.id), ['fonctions']);
  assert.ok(searchMemo(e, 'diminue').some((x) => x.id === 'accords'));
  assert.ok(searchMemo(e, 'relative').some((x) => x.id === 'relatives'));
  const fr = memoEntries(true).find((x) => x.id === 'degres-majeur');
  assert.ok(fr.html.includes('Rém'));
});
