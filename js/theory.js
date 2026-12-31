// Théorie musicale : nommer un accord à partir des notes jouées, l'écrire juste
// dans une tonalité, trouver son degré et sa fonction, deviner la tonalité d'une grille.
// Aucune dépendance au navigateur : testé avec `node --test tests/`.

export const pc = (n) => ((n % 12) + 12) % 12;

const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];
const FR = { C: 'Do', D: 'Ré', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' };

// Nom d'une note hors tonalité : l'usage courant.
const PLAIN = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const PLAIN_ALT = ['C', 'Db', 'D', 'D#', 'E', 'F', 'Gb', 'G', 'G#', 'A', 'A#', 'B'];

// Écriture habituelle des tonalités (une seule par hauteur).
const MAJOR_KEY = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const MINOR_KEY = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];

export const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
};

// Décalage depuis la tonique → degré (index de lettre) et altération du chiffre romain.
const DEGREE_OF = [
  [0, ''], [1, '♭'], [1, ''], [2, '♭'], [2, ''], [3, ''],
  [3, '♯'], [4, ''], [5, '♭'], [5, ''], [6, '♭'], [6, ''],
];
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

function parseName(name) {
  const letter = name[0];
  const acc = name.slice(1);
  const alter = acc === '#' ? 1 : acc === 'b' ? -1 : acc === '##' ? 2 : acc === 'bb' ? -2 : 0;
  return { letterIdx: LETTERS.indexOf(letter), alter };
}

function render(letterIdx, alter, fr) {
  const l = LETTERS[letterIdx];
  const acc = alter === 1 ? '♯' : alter === -1 ? '♭' : alter === 2 ? '𝄪' : alter === -2 ? '𝄫' : '';
  return (fr ? FR[l] : l) + acc;
}

const prettify = (n, fr) => { const p = parseName(n); return render(p.letterIdx, p.alter, fr); };

export function keyName(key, fr = false) {
  const n = (key.mode === 'minor' ? MINOR_KEY : MAJOR_KEY)[pc(key.tonic)];
  return prettify(n, fr) + (key.mode === 'minor' ? ' mineur' : ' majeur');
}

/** Lettre et altération d'une hauteur dans une tonalité (null si l'écriture serait absurde). */
function spellParts(n, key) {
  const p = pc(n);
  const t = parseName((key.mode === 'minor' ? MINOR_KEY : MAJOR_KEY)[pc(key.tonic)]);
  const [step] = DEGREE_OF[pc(p - key.tonic)];
  return withLetter(p, (t.letterIdx + step) % 7);
}

function withLetter(p, letterIdx) {
  let alter = pc(p - LETTER_PC[letterIdx]);
  if (alter > 6) alter -= 12;
  return Math.abs(alter) > 2 ? null : { letterIdx, alter };
}

/** Écrit une hauteur selon la tonalité : en Fa majeur, 10 s'écrit B♭ et pas A♯. */
export function spell(n, key, fr = false) {
  const p = pc(n);
  if (!key) return prettify(PLAIN[p], fr);
  const s = spellParts(p, key);
  return s ? render(s.letterIdx, s.alter, fr) : prettify(PLAIN[p], fr);
}

/** Écriture (lettre + altération) de la fondamentale d'un accord dans une tonalité. */
export function rootParts(n, key) {
  return (key && spellParts(n, key)) || parseName(PLAIN[pc(n)]);
}

/**
 * Écriture de `n` à `steps` lettres au-dessus de `ref` (écrit dans la tonalité) :
 * la quinte diminuée de C s'écrit G♭ (4 lettres plus haut), pas F♯.
 * Les écritures qu'aucun pianiste n'utilise (C♭, F♭, E♯, B♯, doubles altérations)
 * cèdent la place à l'écriture habituelle.
 */
export function partsAbove(n, ref, steps, key) {
  const s = withLetter(pc(n), (rootParts(ref, key).letterIdx + steps) % 7);
  const odd = !s || Math.abs(s.alter) === 2 || (s.alter === -1 && [0, 3].includes(s.letterIdx)) || (s.alter === 1 && [2, 6].includes(s.letterIdx));
  return odd ? rootParts(n, key) : s;
}

export const renderParts = (p, fr = false) => render(p.letterIdx, p.alter, fr);

// Nombre de lettres entre la fondamentale et chaque intervalle (en demi-tons).
const STEPS = [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6];
/** Nombre de lettres pour un intervalle, selon l'accord (la 7e diminuée s'écrit sur la 7e lettre). */
function stepsFor(x, quality) {
  if (x === 6 && quality === '7#11') return 3;
  if (x === 8 && (quality === 'aug' || quality === 'aug7')) return 4;
  if (x === 3 && quality === '7#9') return 1;
  if (x === 9 && quality === 'dim7') return 6;
  return STEPS[x];
}

/**
 * Nom de chaque note d'un accord, écrit depuis sa fondamentale : E7 en Do s'écrit
 * E G♯ B D (et non A♭). Renvoie une Map hauteur (0–11) → nom.
 */
export function toneNames(ch, key, fr = false, rp = null) {
  const r = rp || chordRootParts(ch, key);
  const map = new Map();
  for (const x of Q[ch.quality].iv) {
    const steps = stepsFor(x, ch.quality);
    const p = pc(ch.root + x);
    const s = withLetter(p, (r.letterIdx + steps) % 7);
    map.set(p, s ? render(s.letterIdx, s.alter, fr) : prettify(PLAIN[p], fr));
  }
  if (ch.bass !== undefined && !map.has(pc(ch.bass))) map.set(pc(ch.bass), spell(ch.bass, key, fr));
  return map;
}

/** Coût d'une écriture d'accord : altérations, doubles altérations et notes « bizarres » (C♭, F♭, E♯, B♯). */
function spellingCost(ch, r) {
  let cost = 0;
  for (const x of Q[ch.quality].iv) {
    const s = withLetter(pc(ch.root + x), (r.letterIdx + stepsFor(x, ch.quality)) % 7);
    if (!s) { cost += 6; continue; }
    cost += Math.abs(s.alter) + (Math.abs(s.alter) === 2 ? 4 : 0);
    if ((s.alter === -1 && [0, 3].includes(s.letterIdx)) || (s.alter === 1 && [2, 6].includes(s.letterIdx))) cost += 2;
  }
  return cost;
}

/**
 * Écriture de la fondamentale d'un accord. Dans le ton : celle de la tonalité.
 * Hors du ton : la plus lisible des écritures possibles (en La♭ majeur, B° et non C♭°).
 */
export function chordRootParts(ch, key) {
  const inKey = rootParts(ch.root, key);
  if (!key || !Q[ch.quality]) return inKey;
  if (chordPcs(ch).every((p) => scalePcs(key).includes(p))) return inKey;
  const cands = [inKey, parseName(PLAIN[pc(ch.root)]), parseName(PLAIN_ALT[pc(ch.root)])];
  let best = inKey, bestCost = spellingCost(ch, inKey) - 1; // à égalité, l'écriture du ton
  for (const c of cands.slice(1)) {
    const k = spellingCost(ch, c);
    if (k < bestCost) { best = c; bestCost = k; }
  }
  return best;
}

// ---------------------------------------------------------------- accords

// Qualités reconnues. `third` : 'M' si tierce majeure (chiffre romain en capitales).
// `opt` : notes qu'on peut omettre (la quinte, très souvent absente des voicings).
export const QUALITIES = [
  { id: 'maj', iv: [0, 4, 7], suf: '', third: 'M' },
  { id: 'm', iv: [0, 3, 7], suf: 'm', third: 'm' },
  { id: 'dim', iv: [0, 3, 6], suf: '°', third: 'm' },
  { id: 'aug', iv: [0, 4, 8], suf: '+', third: 'M' },
  { id: 'sus2', iv: [0, 2, 7], suf: 'sus2', third: 'M' },
  { id: 'sus4', iv: [0, 5, 7], suf: 'sus4', third: 'M' },
  { id: '5', iv: [0, 7], suf: '5', third: 'M' },
  { id: '6', iv: [0, 4, 7, 9], suf: '6', third: 'M', opt: [7] },
  { id: 'm6', iv: [0, 3, 7, 9], suf: 'm6', third: 'm', opt: [7] },
  { id: '7', iv: [0, 4, 7, 10], suf: '7', third: 'M', opt: [7] },
  { id: 'M7', iv: [0, 4, 7, 11], suf: 'M7', third: 'M', opt: [7] },
  { id: 'm7', iv: [0, 3, 7, 10], suf: 'm7', third: 'm', opt: [7] },
  { id: 'mM7', iv: [0, 3, 7, 11], suf: 'mM7', third: 'm', opt: [7] },
  { id: 'm7b5', iv: [0, 3, 6, 10], suf: 'ø7', third: 'm' },
  { id: 'dim7', iv: [0, 3, 6, 9], suf: '°7', third: 'm' },
  { id: '7sus4', iv: [0, 5, 7, 10], suf: '7sus4', third: 'M', opt: [7] },
  { id: 'add9', iv: [0, 2, 4, 7], suf: 'add9', third: 'M', opt: [7] },
  { id: 'madd9', iv: [0, 2, 3, 7], suf: 'm(add9)', third: 'm', opt: [7] },
  { id: '69', iv: [0, 2, 4, 7, 9], suf: '6/9', third: 'M', opt: [7] },
  { id: '9', iv: [0, 2, 4, 7, 10], suf: '9', third: 'M', opt: [7] },
  { id: 'M9', iv: [0, 2, 4, 7, 11], suf: 'M9', third: 'M', opt: [7] },
  { id: 'm9', iv: [0, 2, 3, 7, 10], suf: 'm9', third: 'm', opt: [7] },
  { id: 'm11', iv: [0, 2, 3, 5, 7, 10], suf: 'm11', third: 'm', opt: [7, 2] },
  { id: '13', iv: [0, 2, 4, 7, 9, 10], suf: '13', third: 'M', opt: [7, 2] },
  { id: '7b9', iv: [0, 1, 4, 7, 10], suf: '7♭9', third: 'M', opt: [7] },
  { id: '7#9', iv: [0, 3, 4, 7, 10], suf: '7♯9', third: 'M', opt: [7] },
  { id: '7#11', iv: [0, 4, 6, 7, 10], suf: '7♯11', third: 'M', opt: [7] },
  { id: 'aug7', iv: [0, 4, 8, 10], suf: '+7', third: 'M' },
];
const Q = Object.fromEntries(QUALITIES.map((q) => [q.id, q]));
// Plus la qualité est simple, plus on la préfère à égalité.
const SIMPLICITY = Object.fromEntries(QUALITIES.map((q, i) => [q.id, i]));

const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));

/**
 * Nomme l'accord formé par des notes MIDI. Renvoie {root, quality, bass} ou null.
 * La basse (note la plus grave) départage les cas ambigus : C-E-G-A est C6 avec Do
 * à la basse, Am7 avec La à la basse.
 */
export function identifyChord(midis) {
  if (!midis || midis.length < 2) return null;
  const sorted = [...midis].sort((a, b) => a - b);
  const bass = pc(sorted[0]);
  const pcs = [...new Set(sorted.map(pc))];
  if (pcs.length < 2) return null;
  let best = null;
  for (const root of pcs) {
    const rel = pcs.map((p) => pc(p - root));
    for (const q of QUALITIES) {
      if (q.id === '5' && pcs.length !== 2) continue;
      let ok = sameSet(rel, q.iv);
      let omitted = 0;
      if (!ok && q.opt) {
        // Essayer en retirant les notes facultatives (quinte, neuvième…)
        for (const drop of subsets(q.opt)) {
          if (!drop.length) continue;
          if (sameSet(rel, q.iv.filter((x) => !drop.includes(x)))) { ok = true; omitted = drop.length; break; }
        }
      }
      if (!ok) continue;
      // Un accord réduit à deux notes n'est un accord que si c'est une quinte.
      if (pcs.length === 2 && q.id !== '5') continue;
      let score = 100 - SIMPLICITY[q.id] - omitted * 45; // un accord complet passe avant un accord à qui il manque une note, même renversé
      if (root === bass) score += 40;
      if (!best || score > best.score) best = { root, quality: q.id, bass, score };
    }
  }
  if (!best) return null;
  return { root: best.root, quality: best.quality, bass: best.bass };
}

function subsets(arr) {
  const out = [[]];
  for (const x of arr) for (const s of [...out]) out.push([...s, x]);
  return out.sort((a, b) => a.length - b.length);
}

/** Nom affiché : « C♯m7 », « B♭/D »… écrit selon la tonalité si elle est donnée. */
export function chordName(ch, key, fr = false) {
  if (!ch) return '';
  const rp = chordRootParts(ch, key);
  const base = renderParts(rp, fr) + Q[ch.quality].suf;
  if (ch.bass === undefined || ch.bass === ch.root) return base;
  // la basse est écrite comme une note de l'accord (G/B et non G/C♭)
  return base + '/' + toneNames(ch, key, fr, rp).get(pc(ch.bass));
}

export const chordPcs = (ch) => Q[ch.quality].iv.map((x) => pc(ch.root + x));

/** Notes MIDI pour faire entendre un accord (position fondamentale autour du do central). */
export function chordMidis(ch) {
  const root = 48 + pc(ch.root);
  const notes = Q[ch.quality].iv.map((x) => root + x);
  if (ch.bass !== undefined && ch.bass !== ch.root) notes.unshift(36 + pc(ch.bass));
  return notes;
}

// ---------------------------------------------------------------- analyse

const scalePcs = (key, mode = key.mode) => SCALES[mode].map((x) => pc(key.tonic + x));
const contains = (set, pcs) => pcs.every((p) => set.includes(p));

// Fonction tonale des degrés diatoniques (décalage depuis la tonique).
const FUNCTION_MAJOR = { 0: 'tonique', 2: 'sous-dominante', 4: 'tonique', 5: 'sous-dominante', 7: 'dominante', 9: 'tonique', 11: 'dominante' };
const FUNCTION_MINOR = { 0: 'tonique', 2: 'sous-dominante', 3: 'tonique', 5: 'sous-dominante', 7: 'dominante', 8: 'sous-dominante', 10: 'dominante', 11: 'dominante' };

/**
 * Situe un accord dans une tonalité.
 * Renvoie {roman, fn, kind, note} — kind : diatonique | dominante-secondaire | emprunt | chromatique.
 */
const ROOTLESS_Q = ['dim', 'm7b5', 'dim7', 'm6'];

/**
 * Un accord diminué, demi-diminué ou mineur 6 est très souvent une dominante jouée sans sa
 * fondamentale : B° = G7 sans G, Dm6 (D F A B) = G9 sans G, B°7 = G7♭9 sans G.
 * Renvoie {root, quality, score} (la dominante la plus plausible dans la tonalité) ou null.
 */
export function rootlessDominant(ch, key) {
  if (!ch || !ROOTLESS_Q.includes(ch.quality)) return null;
  const pcs = chordPcs(ch);
  let best = null;
  for (let x = 0; x < 12; x++) {
    if (pcs.includes(x)) continue;
    const rel = pcs.map((p) => pc(p - x));
    if (!rel.includes(4) || !rel.includes(10)) continue; // tierce et septième : ce qui fait la dominante
    if (!rel.every((r) => [1, 2, 4, 7, 9, 10].includes(r))) continue;
    const target = pc(x + 5);
    let score = 0;
    if (key) { if (target === pc(key.tonic)) score = 3; else if (scalePcs(key).includes(target)) score = 1; }
    const quality = rel.includes(1) ? '7b9' : rel.includes(9) ? '13' : rel.includes(2) ? '9' : '7';
    if (!best || score > best.score) best = { root: x, quality, score };
  }
  return best;
}

/** Chiffre romain du degré visé par une dominante (« ii », « III »…). */
function targetRoman(targetOff, key) {
  const tq = key.mode === 'minor' ? [0, 3, 7, 8, 10].includes(targetOff) : [0, 5, 7].includes(targetOff);
  const [ts, ta] = DEGREE_OF[targetOff];
  return ta + (tq ? ROMAN[ts] : ROMAN[ts].toLowerCase());
}

export function analyze(ch, key) {
  if (!ch || !key) return null;
  const rl = rootlessDominant(ch, key);
  const rootless = rl && rl.score > 0 ? { root: rl.root, quality: rl.quality, bass: rl.root } : null;
  const off = pc(ch.root - key.tonic);
  const [step, acc] = DEGREE_OF[off];
  const q = Q[ch.quality];
  let numeral = ROMAN[step];
  if (q.third === 'm') numeral = numeral.toLowerCase();
  let suf = q.suf.replace(/^m(?!a)/, '');
  if (ch.quality === 'm') suf = '';
  if (ch.quality === 'mM7') suf = 'M7';
  if (ch.quality === 'madd9') suf = '(add9)';
  const roman = acc + numeral + suf;
  const pcs = chordPcs(ch);
  const scale = scalePcs(key);
  const fns = key.mode === 'minor' ? FUNCTION_MINOR : FUNCTION_MAJOR;

  // En mineur, le V et le vii° viennent de la mineure harmonique : ils restent « dans le ton ».
  const harmonic = key.mode === 'minor' ? [...scale.filter((p) => p !== pc(key.tonic + 10)), pc(key.tonic + 11)] : null;
  if (contains(scale, pcs) || (harmonic && (off === 7 || off === 11) && contains(harmonic, pcs))) {
    return { roman, fn: fns[off] || 'tonique', kind: 'diatonique', note: '', rootless };
  }

  // Hors du ton mais dominante sans fondamentale : on la lit comme la dominante qu'elle est.
  if (rootless) {
    const tOff = pc(rootless.root + 5 - key.tonic);
    const vs = Q[rootless.quality].suf;
    if (tOff === 0) return { roman: 'V' + vs, fn: 'dominante', kind: 'diatonique', note: '', rootless };
    const tr = targetRoman(tOff, key);
    return { roman: 'V' + vs + '/' + tr, fn: 'dominante', kind: 'dominante-secondaire', note: 'prépare le ' + tr, rootless };
  }

  // Dominante secondaire : accord majeur ou 7 qui se résout une quinte plus bas sur un degré du ton.
  const isDominant = ['maj', '7', '9', '13', '7b9', '7#9', '7sus4'].includes(ch.quality);
  const target = pc(ch.root + 5);
  const targetOff = pc(target - key.tonic);
  if (isDominant && targetOff !== 0 && scale.includes(target) && fns[targetOff]) {
    const tr = targetRoman(targetOff, key);
    return { roman: 'V' + (ch.quality === 'maj' ? '' : suf) + '/' + tr, fn: 'dominante', kind: 'dominante-secondaire', note: 'prépare le ' + tr };
  }

  const other = key.mode === 'major' ? 'minor' : 'major';
  if (contains(scalePcs(key, other), pcs)) {
    return { roman, fn: 'couleur', kind: 'emprunt', note: other === 'minor' ? 'emprunté au mode mineur' : 'emprunté au mode majeur' };
  }
  if (ch.quality === '7' && (off === 0 || off === 5)) {
    return { roman, fn: 'couleur', kind: 'couleur blues', note: 'septième de dominante sur le ' + ROMAN[step] + ', typique du blues' };
  }
  return { roman, fn: 'couleur', kind: 'chromatique', note: 'hors tonalité' };
}

export const ALL_KEYS = [];
for (let t = 0; t < 12; t++) for (const mode of ['major', 'minor']) ALL_KEYS.push({ tonic: t, mode });

/** Classe les 24 tonalités selon une liste d'accords ; la première est la plus probable. */
export function guessKeys(chords) {
  const list = chords.filter(Boolean);
  if (!list.length) return [];
  const scored = ALL_KEYS.map((key) => {
    let s = 0;
    list.forEach((ch, i) => {
      const a = analyze(ch, key);
      if (a.kind === 'diatonique') s += 3;
      else if (a.kind === 'dominante-secondaire' || a.kind === 'emprunt' || a.kind === 'couleur blues') s += 1;
      else s -= 2;
      const isTonicChord = ch.root === key.tonic && (key.mode === 'minor' ? Q[ch.quality].third === 'm' : Q[ch.quality].third === 'M');
      if (isTonicChord) s += i === 0 || i === list.length - 1 ? 3 : 1.5;
      if (pc(ch.root - key.tonic) === 7 && Q[ch.quality].third === 'M') {
        const next = list[i + 1];
        if (next && next.root === key.tonic) s += 2; // V → I
      }
    });
    return { key, score: s };
  });
  return scored.sort((a, b) => b.score - a.score).map((x) => x.key);
}

// ---------------------------------------------------------------- cercle des quintes

/** Position (0–11) d'une hauteur sur le cercle des quintes, Do en haut. */
export const fifthsPos = (p) => pc(p * 7);

/**
 * Les tonalités majeures dont la gamme contient toutes ces notes (et donc leurs relatives mineures),
 * dans l'ordre du cercle à partir de Do. Une note : 7 tonalités voisines ; un accord majeur : 3.
 */
export function keysContaining(pcs) {
  const set = [...new Set(pcs.map(pc))];
  if (!set.length) return [];
  const out = [];
  for (let i = 0; i < 12; i++) {
    const t = pc(7 * i);
    const scale = new Set(SCALES.major.map((x) => pc(t + x)));
    if (set.every((p) => scale.has(p))) out.push(t);
  }
  return out;
}

// ---------------------------------------------------------------- gamme d'une improvisation

const HARMONIC_MINOR = [0, 2, 3, 5, 7, 8, 11];

/**
 * Devine la gamme à partir de notes jouées (numéros MIDI, dans l'ordre).
 * Les notes graves (main gauche) pèsent plus pour choisir la tonique, comme une basse.
 * Renvoie les gammes classées : { key, harmonic, pcs (depuis la tonique), out (notes jouées hors gamme), fit }.
 */
export function guessScales(played) {
  const w = Array(12).fill(0);
  const bass = Array(12).fill(0);
  played.forEach((n) => { w[pc(n)] += 1; if (n < 55) bass[pc(n)] += 1; });
  const total = w.reduce((a, b) => a + b, 0);
  if (!total) return [];
  const cands = [];
  for (let t = 0; t < 12; t++) {
    cands.push({ key: { tonic: t, mode: 'major' }, harmonic: false, steps: SCALES.major });
    cands.push({ key: { tonic: t, mode: 'minor' }, harmonic: false, steps: SCALES.minor });
    // le mineur harmonique seulement s'il sert : la sensible (7e haussée) a été jouée
    if (w[pc(t + 11)] && w[pc(t + 8)] + w[pc(t + 3)]) cands.push({ key: { tonic: t, mode: 'minor' }, harmonic: true, steps: HARMONIC_MINOR });
  }
  const res = cands.map((c) => {
    const pcs = c.steps.map((s) => pc(c.key.tonic + s));
    const set = new Set(pcs);
    let fit = 0, outW = 0;
    for (let p = 0; p < 12; p++) if (set.has(p)) fit += w[p]; else outW += w[p];
    const t = c.key.tonic;
    const third = c.key.mode === 'minor' ? 3 : 4;
    const tonic = 2 * w[t] + 3 * bass[t] + w[pc(t + 7)] + bass[pc(t + 7)] + w[pc(t + third)];
    const score = (fit - 3 * outW) * 10 + tonic - (c.harmonic ? 5 : 0);
    const out = [...new Set(played.map(pc))].filter((p) => !set.has(p));
    return { key: c.key, harmonic: c.harmonic, pcs, out, fit: fit / total, score };
  });
  return res.sort((a, b) => b.score - a.score);
}

/** Noms des notes d'une gamme trouvée par guessScales, depuis la tonique (La Si Do Ré Mi Fa Sol♯). */
export function scaleNoteNames(g, fr = false) {
  return g.pcs.map((p, i) => (g.harmonic && i === 6 ? renderParts(partsAbove(p, g.key.tonic, 6, g.key), fr) : spell(p, g.key, fr)));
}

/** Nom d'une gamme trouvée : « La mineur harmonique », « Sol majeur ». */
export const scaleName = (g, fr = false) => keyName(g.key, fr) + (g.harmonic ? ' harmonique' : '');

/**
 * Un accord diminué 7 a quatre noms possibles (ses quatre notes sont à égale distance).
 * Dans une tonalité, on le nomme depuis la sensible de la dominante qu'il remplace :
 * en Do mineur, F–A♭–B–D s'appelle B°7/F (G7♭9 sans G), pas F°7.
 */
export function nameInKey(ch, key) {
  if (!ch || !key) return ch;
  if (ch.quality === 'dim7') {
    const rl = rootlessDominant(ch, key);
    return rl && rl.score > 0 ? { ...ch, root: pc(rl.root + 4) } : ch;
  }
  // Accord à double lecture (E♭6 = Cm7/E♭, C6 = Am7/C…) : si l'une des lectures a
  // pour fondamentale la tonique du morceau, c'est elle qu'on affiche.
  if (ch.root === key.tonic) return ch;
  const alt = chordReadings(ch).find((r) => r.root === key.tonic);
  return alt ? { ...ch, root: alt.root, quality: alt.quality } : ch;
}

/** Les autres noms possibles pour exactement les mêmes notes (sans note omise). */
export function chordReadings(ch) {
  const pcs = chordPcs(ch);
  const out = [];
  for (const root of pcs) {
    const rel = pcs.map((p) => pc(p - root));
    for (const q of QUALITIES) {
      if (q.id === '5' || (root === ch.root && q.id === ch.quality)) continue;
      if (sameSet(rel, q.iv)) out.push({ root, quality: q.id });
    }
  }
  return out;
}
