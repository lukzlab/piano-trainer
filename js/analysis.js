// L'analyse d'une grille : pour chaque accord, son degré, sa place sous les doigts (main gauche,
// main droite au plus près du précédent) et les notes qui sortent de la gamme, avec pourquoi.
// Plus les motifs connus (suite pop, cadence andalouse, ii – V – I…) et le dessin de la basse.
// Logique seule, testée avec `node --test tests/`.
import { pc, analyze, chordName, chordPcs, SCALES, spell, toneNames, keyName } from './theory.js';
import { voiceAll } from './jazz.js';

const scaleOf = (key) => SCALES[key.mode === 'minor' ? 'minor' : 'major'].map((s) => pc(key.tonic + s));
const bassOf = (ch) => (ch.bass ?? ch.root);
const sameChord = (a, b) => a.root === b.root && a.quality === b.quality && bassOf(a) === bassOf(b);

/** Sans les répétitions d'un accord sur plusieurs mesures. */
export function distinct(chords) {
  const out = [];
  chords.forEach((c) => { if (!out.length || !sameChord(out[out.length - 1], c)) out.push(c); });
  if (out.length > 2 && sameChord(out[0], out[out.length - 1])) out.pop(); // la boucle revient au début
  return out;
}

/** Le même accord, k demi-tons plus haut. */
export const shiftChord = (ch, k) => ({ ...ch, root: pc(ch.root + k), bass: pc(bassOf(ch) + k) });

// Signature d'un accord dans la tonalité : écart à la tonique + couleur (m, o), sans les 7e.
function sig(ch, key) {
  const p = chordPcs(ch).map((x) => pc(x - ch.root));
  const col = p.includes(3) && !p.includes(4) ? (p.includes(6) && !p.includes(7) ? 'o' : 'm') : '';
  return pc(ch.root - key.tonic) + col;
}

/** Les motifs à reconnaître. Les boucles tournent : on les cherche aussi décalées. */
export const PATTERNS = [
  { id: 'pop', mode: 'major', sig: ['0', '7', '9m', '5'], name: 'La suite pop', roman: 'I – V – vi – IV', ex: 'Let It Be, With or Without You, Someone Like You' },
  { id: 'doowop', mode: 'major', sig: ['0', '9m', '5', '7'], name: 'La suite des années 50', roman: 'I – vi – IV – V', ex: 'Stand By Me' },
  { id: 'canon', mode: 'major', sig: ['0', '7', '9m', '4m', '5', '0', '5', '7'], name: 'La grille du Canon', roman: 'I – V – vi – iii – IV – I – IV – V', ex: 'Canon en ré', exact: true },
  { id: 'andalouse', mode: 'minor', sig: ['0m', '10', '8', '7'], name: 'La cadence andalouse', roman: 'i – ♭VII – ♭VI – V', ex: 'Hit the Road Jack' },
  { id: 'popmin', mode: 'minor', sig: ['0m', '8', '3', '10'], name: 'La suite pop, en mineur', roman: 'i – ♭VI – ♭III – ♭VII', ex: 'le refrain de Hello' },
  { id: 'descente', mode: 'minor', sig: ['0m', '10', '8'], name: 'La descente mineure', roman: 'i – ♭VII – ♭VI', ex: 'Hello, Stairway to Heaven' },
  { id: 'iiVI', mode: 'major', sig: ['2m', '7', '0'], name: 'Le ii – V – I', roman: 'ii – V – I', ex: 'la base du jazz', open: true },
  { id: 'iiVImin', mode: 'minor', sig: ['2o', '7', '0m'], name: 'Le ii – V – i mineur', roman: 'iiø – V – i', ex: 'Les Feuilles mortes', open: true },
  { id: 'rock', mode: 'major', sig: ['0', '5', '7'], name: 'Les trois accords du rock', roman: 'I – IV – V', ex: 'Twist and Shout', open: true },
];

/** Les motifs présents dans une suite d'accords (déjà sans répétitions). */
export function findPatterns(chords, key) {
  if (!key || chords.length < 3) return [];
  const s = chords.map((c) => sig(c, key));
  const n = s.length;
  const found = [];
  for (const p of PATTERNS) {
    if (p.mode !== key.mode) continue;
    const L = p.sig.length;
    if (L > n) continue;
    if (p.exact && n !== L) continue;
    let at = -1;
    // une boucle (fermée) se lit en rond ; un enchaînement « ouvert » (ii – V – I) se lit tel quel
    const span = p.open ? n - L + 1 : n;
    for (let i = 0; i < span && at < 0; i++) if (p.sig.every((x, j) => s[(i + j) % n] === x)) at = i;
    if (at < 0) continue;
    const rotated = !p.open && at > 0 && L === n;
    found.push({ ...p, at, rotated });
  }
  // un motif contenu dans un plus grand déjà trouvé (descente dans l'andalouse) n'apporte rien
  return found.filter((f) => !found.some((g) => g !== f && g.sig.length > f.sig.length && g.sig.join().includes(f.sig.join())));
}

/** Le dessin de la basse : pas à pas, de quinte en quinte, ou libre. */
export function bassLine(chords, key, fr = false) {
  const b = chords.map(bassOf);
  const names = b.map((p) => spell(p, key, fr));
  if (b.length < 3) return { names, text: '' };
  const iv = b.slice(1).map((x, i) => { const d = pc(x - b[i]); return d > 6 ? d - 12 : d; });
  // une basse tenue sous deux accords (La♭/Mi♭ puis Mi♭) ne casse pas la descente
  const nz = iv.filter((d) => d !== 0);
  const held = b.findIndex((x, i) => i > 0 && x === b[i - 1]);
  const hold = held > 0 ? ` Elle reste sur ${names[held]} pendant deux accords : c’est l’accord qui change au-dessus.` : '';
  const steps = nz.length >= 2 && nz.every((d) => Math.abs(d) <= 2);
  if (steps && nz.every((d) => d < 0)) return { names, text: 'La basse descend pas à pas, sans jamais sauter : c’est elle qui donne ce sentiment de « chute » douce.' + hold };
  if (steps && nz.every((d) => d > 0)) return { names, text: 'La basse monte pas à pas : chaque accord pousse vers le suivant, la tension grimpe.' + hold };
  const fifths = iv.filter((d) => d === 5 || d === -7 || d === 7 - 12).length;
  if (fifths >= iv.length - 1 && fifths >= 2) return { names, text: 'Les basses tombent de quinte en quinte : sur la boussole, le trajet fait le tour du cercle, pas à pas.' };
  const small = iv.filter((d) => Math.abs(d) <= 2).length;
  if (small >= Math.ceil(iv.length * 0.6)) return { names, text: 'La basse avance surtout par petits pas : peu de sauts, la ligne se chante facilement.' };
  return { names, text: '' };
}

const plain = (s) => s.replace(/𝄪/g, ' double dièse').replace(/𝄫/g, ' double bémol');

/** Les notes d'un accord hors de la gamme, et ce qu'elles font. */
export function outNotes(ch, key, fr = false) {
  const sc = scaleOf(key);
  const tn = toneNames(ch, key, fr);
  const name = (p) => plain(tn.get(p) || spell(p, key, fr));
  const out = chordPcs(ch).filter((p) => !sc.includes(p));
  if (!out.length) return null;
  const a = analyze(ch, key);
  const tonic = spell(key.tonic, key, fr);
  const off = pc(ch.root - key.tonic);
  const lead = pc(key.tonic + 11);
  let text;
  if (key.mode === 'minor' && out.includes(lead) && (off === 7 || off === 11)) {
    text = `${name(lead)} est la sensible : un demi-ton sous ${tonic}, elle tire vers la maison. Elle vient du mineur harmonique ; sans elle, le V serait mineur et l’arrivée molle.`;
  } else if (a.kind === 'dominante-secondaire') {
    const target = pc(ch.root + 5);
    const third = pc(ch.root + 4);
    text = `${a.roman} : ${name(third)} monte d’un demi-ton vers ${spell(target, key, fr)}. Cet accord est le V de ${spell(target, key, fr)} : il le prépare, comme une petite cadence à l’intérieur du morceau.`;
  } else if (a.kind === 'emprunt') {
    const par = { tonic: key.tonic, mode: key.mode === 'major' ? 'minor' : 'major' };
    text = `Accord emprunté à ${keyName(par, fr)} : ${out.map(name).join(', ')} ${out.length > 1 ? 'viennent' : 'vient'} de la gamme voisine, même tonique. C’est une couleur, ${key.mode === 'major' ? 'plus sombre' : 'plus lumineuse'}, sans changer de maison.`;
  } else if (a.kind === 'couleur blues') {
    text = `La 7e (${out.map(name).join(', ')}) n’est pas dans la gamme : c’est la couleur du blues, qui met des 7 partout.`;
  } else {
    text = `${out.map(name).join(', ')} : hors de la gamme. Une couleur passagère, ou le signe d’un changement de tonalité.`;
  }
  return { pcs: out, text };
}

/** Le nom de l'accord, sa fondamentale écrite comme dans la gamme : Ré♯ (= Mi♭) en Sol♯ mineur. */
export function nameInScale(ch, key, fr = false) {
  const nm = chordName(ch, key, fr);
  if (!key || !scaleOf(key).includes(ch.root)) return nm;
  const rootNm = chordName({ root: ch.root, quality: 'maj', bass: ch.root }, key, fr);
  const want = spell(ch.root, key, fr);
  if (!nm.startsWith(rootNm) || rootNm === want) return nm;
  let rest = nm.slice(rootNm.length);
  const slash = rest.indexOf('/');
  if (slash >= 0) rest = rest.slice(0, slash) + '/' + spell(bassOf(ch), key, fr);
  return want + rest;
}

const FN = { tonique: 'repos', 'sous-dominante': 'départ', dominante: 'tension', couleur: 'couleur' };

/**
 * L'analyse d'une partie : les accords (sans répétitions), chacun avec son nom, son degré,
 * sa fonction, ses notes sous les doigts et ses notes hors gamme. Plus motifs et basse.
 */
export function analyzePart(chords, key, fr = false) {
  const list = distinct(chords);
  const voiced = voiceAll(list);
  const steps = list.map((ch, i) => {
    const a = key ? analyze(ch, key) : null;
    const v = voiced[i];
    const out = key ? outNotes(ch, key, fr) : null;
    const tn = toneNames(ch, key, fr);
    const sc = key ? scaleOf(key) : [];
    // les notes de la gamme s'écrivent comme dans la gamme (La♯, Ré♯ en Sol♯ mineur), les autres comme dans l'accord
    const label = (m) => { if (sc.includes(pc(m))) return spell(pc(m), key, fr); const n = tn.get(pc(m)) || spell(pc(m), key, fr); return /𝄪|𝄫/.test(n) ? spell(pc(m), key, fr) : n; };
    return {
      ch, name: nameInScale(ch, key, fr), roman: a ? a.roman : '', fn: a ? FN[a.fn] || a.fn : '',
      lh: v[0], rh: v.slice(1), labels: Object.fromEntries(v.map((m) => [m, label(m)])),
      hot: out ? v.filter((m) => out.pcs.includes(pc(m))) : [], out,
    };
  });
  // les voix de la main droite, quand chaque accord a le même nombre de notes
  const n = steps.length && steps[0].rh.length;
  const voices = n && steps.every((s) => s.rh.length === n)
    ? Array.from({ length: n }, (_, j) => steps.map((s) => s.labels[s.rh[n - 1 - j]]))
    : null;
  const moved = steps.length > 1 ? steps.slice(1).reduce((t, s, i) => t + s.rh.reduce((u, m) => u + Math.min(...steps[i].rh.map((x) => Math.abs(x - m))), 0), 0) / (steps.length - 1) / (n || 1) : 0;
  return { steps, patterns: findPatterns(list, key), bass: bassLine(list, key, fr), voices, smooth: moved <= 2.5 };
}

/** Un clavier dessiné (SVG) : main gauche en bleu, main droite en orange, hors gamme en rouge. */
export function keyboardSvg({ lh, rh = [], hot = [], labels = {} }) {
  const all = [lh, ...rh].filter((m) => m != null);
  const lo = Math.min(36, Math.floor(Math.min(...all) / 12) * 12);
  const hi = Math.max(71, Math.ceil((Math.max(...all) + 1) / 12) * 12 - 1);
  const isB = (m) => [1, 3, 6, 8, 10].includes(m % 12);
  const whites = [];
  for (let m = lo; m <= hi; m++) if (!isB(m)) whites.push(m);
  const W = 28, KH = 130, BH = 82, BW = 17, X0 = 4;
  const x = (m) => (isB(m) ? X0 + (whites.indexOf(m - 1) + 1) * W : X0 + whites.indexOf(m) * W + W / 2);
  let s = `<svg viewBox="0 0 ${X0 * 2 + whites.length * W} ${KH + 26}" class="an-kb" role="img">`;
  s += whites.map((m, i) => `<rect class="kw" x="${X0 + i * W}" y="4" width="${W}" height="${KH}" rx="3"/>`).join('');
  for (let m = lo; m <= hi; m++) if (isB(m)) s += `<rect class="kb" x="${x(m) - BW / 2}" y="4" width="${BW}" height="${BH}" rx="2"/>`;
  const dot = (m, cls) => {
    const cy = 4 + (isB(m) ? BH - 16 : KH - 20);
    const t = String(labels[m] || '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
    return `<circle class="${cls}" cx="${x(m)}" cy="${cy}" r="12.5"/><text x="${x(m)}" y="${cy + 4}" text-anchor="middle">${t}</text>`;
  };
  if (lh != null) s += dot(lh, 'lh');
  s += rh.map((m) => dot(m, hot.includes(m) ? 'hot' : 'rh')).join('');
  if (60 >= lo && 60 <= hi) s += `<text class="mid" x="${x(60)}" y="${KH + 20}" text-anchor="middle">Do du milieu</text>`;
  return s + '</svg>';
}
