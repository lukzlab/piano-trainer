// Grilles d'exemple, pour découvrir l'appli : du plus simple au jazz.
// Écrites en notation courante (« Am7 », « F/A », « B♭M7 »…) puis converties.

const LETTER = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const SUFFIX = { '': 'maj', m: 'm', '7': '7', M7: 'M7', m7: 'm7', m7b5: 'm7b5', dim: 'dim', sus4: 'sus4', '6': '6', m6: 'm6' };

function note(s) {
  const base = LETTER[s[0]];
  const acc = s[1] === '#' ? 1 : s[1] === 'b' ? -1 : 0;
  return { pc: (base + acc + 12) % 12, len: acc ? 2 : 1 };
}

/** « F#m7/E » → {root, quality, bass} */
export function parseChord(name) {
  const [main, slash] = name.split('/');
  const r = note(main);
  const quality = SUFFIX[main.slice(r.len)];
  if (!quality) throw new Error('Accord inconnu : ' + name);
  return { root: r.pc, quality, bass: slash ? note(slash).pc : r.pc };
}

const grid = (sections) => sections.map(([name, chords]) => ({ name, chords: chords.split(' ').map(parseChord) }));

export const EXAMPLES = [
  {
    id: 'let-it-be',
    title: 'Let It Be — The Beatles',
    blurb: 'Pop · Do majeur · les quatre accords I V vi IV',
    key: { tonic: 0, mode: 'major' },
    sections: grid([
      ['Couplet', 'C G Am F C G F C'],
      ['Refrain', 'Am G F C C G F C'],
    ]),
  },
  {
    id: 'stand-by-me',
    title: 'Stand By Me — Ben E. King',
    blurb: 'Soul · La majeur · I vi IV V, la grille des années 50',
    key: { tonic: 9, mode: 'major' },
    sections: grid([
      ['Couplet', 'A A F#m F#m D E A A'],
    ]),
  },
  {
    id: 'someone-like-you',
    title: 'Someone Like You — Adele',
    blurb: 'Pop piano · La majeur · une basse qui descend (E/G♯)',
    key: { tonic: 9, mode: 'major' },
    sections: grid([
      ['Couplet', 'A E/G# F#m D'],
      ['Refrain', 'D E F#m D A E F#m D'],
    ]),
  },
  {
    id: 'autumn-leaves',
    title: 'Les feuilles mortes (Autumn Leaves)',
    blurb: 'Jazz · Sol mineur · des ii–V partout',
    key: { tonic: 7, mode: 'minor' },
    sections: grid([
      ['A', 'Cm7 F7 BbM7 EbM7 Am7b5 D7 Gm'],
      ['B', 'Am7b5 D7 Gm Cm7 F7 BbM7 EbM7 Am7b5 D7 Gm7 C7 Fm7 Bb7 EbM7 Am7b5 D7 Gm'],
    ]),
  },
  {
    id: 'blues-c',
    title: 'Blues en Do (12 mesures)',
    blurb: 'Blues · Do · trois accords de septième',
    key: { tonic: 0, mode: 'major' },
    sections: grid([
      ['Grille', 'C7 F7 C7 C7 F7 F7 C7 C7 G7 F7 C7 G7'],
    ]),
  },
];
