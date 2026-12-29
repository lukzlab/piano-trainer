// Le mémo : la théorie de rappel, rangée en fiches et cherchable. Les tableaux sont calculés
// (gammes, accords, degrés) pour être justes dans toutes les tonalités et les deux notations.
import { pc, spell, keyName, chordName, toneNames, SCALES } from './theory.js';
import { STEPS } from './path.js';

const MAJOR_ORDER = [0, 7, 2, 9, 4, 11, 6, 5, 10, 3, 8, 1]; // dièses puis bémols
const table = (head, rows) => `<table class="memo-t"><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead>
  <tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
const scaleNotes = (key, fr) => SCALES[key.mode].map((o) => spell(pc(key.tonic + o), key, fr)).join(' ');
const ch = (root, quality) => ({ root, quality, bass: root });

const CHORDS = [
  ['maj', 'Majeur', '4 + 3', 'ouvert, stable'], ['m', 'Mineur', '3 + 4', 'plus sombre'], ['dim', 'Diminué', '3 + 3', 'tendu, instable'],
  ['aug', 'Augmenté', '4 + 4', 'flottant'], ['sus4', 'Sus4', '5 + 2', 'suspendu, veut redescendre sur la tierce'],
  ['M7', 'Majeur 7 (maj7)', 'majeur + 7e majeure (1 demi-ton sous l’octave)', 'doux, rêveur'],
  ['7', 'Septième de dominante (7)', 'majeur + 7e mineure (1 ton sous l’octave)', 'tension, veut se résoudre'],
  ['m7', 'Mineur 7 (m7)', 'mineur + 7e mineure', 'doux, soul, jazz'], ['m7b5', 'Demi-diminué (ø7)', 'diminué + 7e mineure', 'le ii du mineur'],
  ['dim7', 'Diminué 7 (°7)', '3 + 3 + 3', 'dominante sans fondamentale, avec ♭9'],
  ['6', 'Sixte (6)', 'majeur + 6te', 'rétro, jazz'], ['9', 'Neuvième (9)', '7 + 9e', 'dominante plus riche'],
];

const INTERVALS = [
  [0, 'Unisson'], [1, 'Seconde mineure (demi-ton)'], [2, 'Seconde majeure (ton)'], [3, 'Tierce mineure'], [4, 'Tierce majeure'],
  [5, 'Quarte juste'], [6, 'Triton (quarte augmentée / quinte diminuée)'], [7, 'Quinte juste'], [8, 'Sixte mineure'],
  [9, 'Sixte majeure'], [10, 'Septième mineure'], [11, 'Septième majeure'], [12, 'Octave'],
];

/** Toutes les fiches, dans l'ordre d'affichage. */
export function memoEntries(fr = false) {
  const C = { tonic: 0, mode: 'major' }, Am = { tonic: 9, mode: 'minor' };
  const nm = (c, k) => chordName(c, k, fr);
  const notes = (c, k) => [...toneNames(c, k, fr).values()].join(' ');
  const out = [
    {
      id: 'intervalles', title: 'Les intervalles', tags: 'demi-ton ton tierce quinte quarte sixte septième octave triton',
      html: table(['Demi-tons', 'Nom', `Depuis ${spell(0, C, fr)}`], INTERVALS.map(([n, name]) => [n, name, spell(n % 12, C, fr)])),
    },
    {
      id: 'gamme-majeure', title: 'Les 12 gammes majeures', tags: 'gamme majeure armure dièse bémol ton demi-ton',
      html: `<p>Toujours la même forme : <b>ton, ton, demi-ton, ton, ton, ton, demi-ton</b>.</p>`
        + table(['Gamme', 'Notes', 'Armure'], MAJOR_ORDER.map((t, i) => {
          const k = { tonic: t, mode: 'major' };
          const acc = i <= 6 ? (i ? i + ' ♯' : '—') : (12 - i) + ' ♭';
          return [keyName(k, fr), scaleNotes(k, fr), acc];
        })),
    },
    {
      id: 'armure', title: 'Ordre des dièses et des bémols', tags: 'armure dièse bémol cercle des quintes',
      html: `<p>Dièses : <b>${fr ? 'Fa♯ Do♯ Sol♯ Ré♯ La♯ Mi♯ Si♯' : 'F♯ C♯ G♯ D♯ A♯ E♯ B♯'}</b>. Le dernier dièse est la 7e note de la gamme (Fa♯ en Sol).</p>
        <p>Bémols : <b>${fr ? 'Si♭ Mi♭ La♭ Ré♭ Sol♭ Do♭ Fa♭' : 'B♭ E♭ A♭ D♭ G♭ C♭ F♭'}</b>. L’avant-dernier bémol donne le nom de la gamme (Si♭ Mi♭ → Si♭ majeur).</p>
        <p>Sur la boussole : un dièse de plus à chaque case vers la droite, un bémol de plus vers la gauche.</p>`,
    },
    {
      id: 'mineures', title: 'Gammes mineures : naturelle, harmonique', tags: 'mineur naturelle harmonique sensible relative',
      html: `<p><b>Naturelle</b> : les notes de la relative majeure, depuis la 6e note. <b>Harmonique</b> : la 7e monte d’un demi-ton (la sensible), ce qui rend le V majeur.</p>`
        + table(['Mineure', 'Naturelle', '7e harmonique'], [9, 4, 11, 6, 1, 8, 2, 7, 0, 5, 10, 3].map((t) => {
          const k = { tonic: t, mode: 'minor' };
          return [keyName(k, fr), scaleNotes(k, fr), spell(pc(t + 11), k, fr)];
        })),
    },
    {
      id: 'relatives', title: 'Relatives et homonymes', tags: 'relative homonyme majeur mineur passer',
      html: `<p><b>Relative</b> : mêmes notes. Mineure = 3 demi-tons sous la majeure. <b>Homonyme</b> : même tonique, autre couleur (Do majeur ↔ Do mineur : 3e, 6e, 7e baissées).</p>`
        + table(['Majeure', 'Relative mineure'], MAJOR_ORDER.map((t) => [keyName({ tonic: t, mode: 'major' }, fr), keyName({ tonic: pc(t - 3), mode: 'minor' }, fr)])),
    },
    {
      id: 'accords', title: 'Formules d’accords', tags: 'accord majeur mineur diminué augmenté sus maj7 m7 7 septième sixte neuvième formule',
      html: table(['Accord', 'Construction (demi-tons)', `Sur ${spell(0, C, fr)}`, 'Couleur'],
        CHORDS.map(([q, name, f, color]) => [name, f, `<b>${nm(ch(0, q), C)}</b> : ${notes(ch(0, q), C)}`, color])),
    },
    {
      id: 'degres-majeur', title: 'Les accords d’une gamme majeure', tags: 'degré chiffre romain I ii iii IV V vi vii majeur',
      html: `<p>Majuscule = majeur, minuscule = mineur, ° = diminué. Avec la 7e : Imaj7 ii7 iii7 IVmaj7 V7 vi7 viiø7.</p>`
        + table(['Degré', 'Fonction', 'En Do', 'En Sol', 'En Fa'], [
          ['I', 'tonique (maison)', 0, 'maj'], ['ii', 'sous-dominante', 2, 'm'], ['iii', 'tonique', 4, 'm'], ['IV', 'sous-dominante (départ)', 5, 'maj'],
          ['V', 'dominante (tension)', 7, 'maj'], ['vi', 'tonique (relative)', 9, 'm'], ['vii°', 'dominante', 11, 'dim'],
        ].map(([r, f, o, q]) => [r, f, ...[0, 7, 5].map((t) => nm(ch(pc(t + o), q), { tonic: t, mode: 'major' }))])),
    },
    {
      id: 'degres-mineur', title: 'Les accords d’une gamme mineure', tags: 'degré mineur i iv V bVI bVII bIII dominante harmonique',
      html: `<p>Le V est presque toujours <b>majeur</b> (ou V7) grâce à la mineure harmonique.</p>`
        + table(['Degré', 'En La mineur', 'En Do mineur'], [['i', 0, 'm'], ['ii°', 2, 'dim'], ['♭III', 3, 'maj'], ['iv', 5, 'm'], ['V / V7', 7, '7'], ['♭VI', 8, 'maj'], ['♭VII', 10, 'maj']]
          .map(([r, o, q]) => [r, nm(ch(pc(9 + o), q), Am), nm(ch(pc(0 + o), q), { tonic: 0, mode: 'minor' })])),
    },
    {
      id: 'fonctions', title: 'Fonctions et cadences', tags: 'tonique sous-dominante dominante cadence parfaite plagale rompue demi-cadence',
      html: table(['Nom', 'Degrés', 'Effet'], [
        ['Cadence parfaite', 'V → I', 'fin franche, retour à la maison'], ['Cadence plagale', 'IV → I', '« amen », plus douce'],
        ['Cadence rompue', 'V → vi', 'surprise : on attendait I'], ['Demi-cadence', '… → V', 'suspendu, la phrase continue'],
        ['ii – V – I', 'ii → V → I', 'l’enchaînement roi du jazz'],
      ]),
    },
    {
      id: 'suites', title: 'Suites d’accords fréquentes', tags: 'progression suite pop andalouse 50s blues',
      html: table(['Suite', 'En Do', 'On l’entend dans…'], [
        ['I – V – vi – IV', 'C G Am F', 'Let It Be, With or Without You'], ['I – vi – IV – V', 'C Am F G', 'Stand By Me (années 50)'],
        ['vi – IV – I – V', 'Am F C G', 'Zombie, Despacito'], ['ii – V – I', 'Dm7 G7 Cmaj7', 'standards de jazz'],
        ['i – ♭VII – ♭VI – V', 'Am G F E (en La mineur)', 'Hit the Road Jack'], ['Blues 12 mesures', 'C7 F7 C7 C7 F7 F7 C7 C7 G7 F7 C7 G7', 'blues, rock’n’roll'],
      ]),
    },
    {
      id: 'renversements', title: 'Renversements et jeu lié', tags: 'renversement position basse lié voicing',
      html: `<p>Do – Mi – Sol (position fondamentale), Mi – Sol – Do (1er renversement), Sol – Do – Mi (2e renversement). Pour enchaîner : garde les notes communes, déplace les autres du plus petit pas.</p>
        <p>Un accord « / » (C/E) indique la basse : C avec Mi au grave.</p>`,
    },
    {
      id: 'sans-fondamentale', title: 'Accords déguisés : dominante sans fondamentale', tags: 'dominante sans fondamentale diminué B° G7 bruno 7b9',
      html: `<p>B° (Si Ré Fa) = G7 sans le Sol. B°7 (Si Ré Fa La♭) = G7♭9 sans le Sol. Dm6 (Ré Fa La Si) = G9 sans le Sol. Les pianistes laissent souvent la fondamentale à la basse… ou ne la jouent pas du tout.</p>`,
    },
  ];
  // les leçons du parcours, pour les relire sans refaire l'étape
  for (const s of STEPS.filter((x) => x.lesson && x.lesson.length)) {
    out.push({ id: 'lecon-' + s.id, title: `Leçon ${s.n} · ${s.title}`, tags: s.goal, html: s.lesson.map((p) => `<p>${p}</p>`).join(''), lesson: true });
  }
  return out;
}

const norm = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/<[^>]+>/g, ' ');

/** Fiches qui contiennent tous les mots cherchés (sans tenir compte des accents). */
export function searchMemo(entries, q) {
  const words = norm(q).split(/\s+/).filter(Boolean);
  if (!words.length) return entries;
  return entries.filter((e) => { const t = norm(e.title + ' ' + e.tags + ' ' + e.html); return words.every((w) => t.includes(w)); });
}
