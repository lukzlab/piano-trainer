// Jazzifier une grille par paliers, et placer chaque accord sous les doigts en jeu lié.
// Aucune dépendance au navigateur : testé avec `node --test tests/`.
import { pc, analyze, chordPcs, chordName, partsAbove, renderParts, toneNames, SCALES, QUALITIES } from './theory.js';

const Q = Object.fromEntries(QUALITIES.map((q) => [q.id, q]));

export const LEVELS = [
  { id: 0, short: 'Telle quelle', title: 'Ta grille', intro: '' },
  { id: 1, short: '7e', title: 'Septièmes', intro: 'Chaque accord reçoit sa septième : la première couleur du jazz.' },
  { id: 2, short: '9e', title: 'Couleurs', intro: 'Neuvièmes, 6/9 et 13e : le son « piano jazz », sans changer la grille.' },
  { id: 3, short: 'ii–V', title: 'Dominantes', intro: 'Avant chaque accord, on glisse celui qui l’appelle : sa dominante, ou un ii–V.' },
  { id: 4, short: 'Triton', title: 'Substitutions', intro: 'Les dominantes cèdent la place à celles à un triton : la basse descend par demi-tons.' },
];

const DOMINANTS = ['7', '9', '13', '7b9', '7#9', '7#11'];
const scaleOf = (key) => SCALES[key.mode].map((x) => pc(key.tonic + x));
/** Les notes ajoutées, écrites depuis la fondamentale de l'accord qui les reçoit. */
const added = (from, to, key, fr) => {
  const names = toneNames(to, key, fr);
  return chordPcs(to).filter((p) => !chordPcs(from).includes(p)).map((p) => names.get(p)).join(', ');
};

/** Garde la basse d'un accord renversé si elle appartient encore au nouvel accord. */
function withQuality(ch, quality) {
  const out = { root: ch.root, quality, bass: ch.root };
  if (ch.bass !== undefined && Q[quality].iv.includes(pc(ch.bass - ch.root))) out.bass = ch.bass;
  return out;
}

/** La tierce que porte, dans la tonalité, l'accord bâti sur cette hauteur. */
function thirdIn(p, key) {
  return scaleOf(key).includes(pc(p + 4)) ? 'M' : 'm';
}

// ───────────────────────────────────────────── palier 1 : septièmes

function seventhOf(ch, key) {
  const a = analyze(ch, key);
  const off = pc(ch.root - key.tonic);
  switch (ch.quality) {
    case 'maj': case 'add9': case '5': case 'sus2':
      if (a.kind === 'dominante-secondaire' || off === 7 || off === 10) return '7';
      return 'M7';
    case 'm': case 'madd9': return 'm7';
    case 'dim': return (key.mode === 'major' && off === 11) || (key.mode === 'minor' && off === 2) ? 'm7b5' : 'dim7';
    case 'sus4': return off === 7 || a.kind === 'dominante-secondaire' ? '7sus4' : 'sus4';
    case '6': return 'M7';
    case 'm6': return 'm7';
    default: return ch.quality;
  }
}

function whySeventh(from, to, key, fr) {
  if (from.quality === to.quality) return 'Déjà enrichi : on le garde tel quel.';
  const n = added(from, to, key, fr);
  const a = analyze(to, key);
  switch (to.quality) {
    case 'M7': return `On ajoute la 7e majeure (${n}) : couleur douce et lumineuse.`;
    case 'm7': return `On ajoute la 7e (${n}) : l’accord mineur devient plus moelleux.`;
    case '7': return a.fn === 'dominante'
      ? `On ajoute la 7e (${n}) : avec la tierce, elle forme le triton qui appelle la résolution.`
      : `On ajoute la 7e (${n}) : la couleur blues.`;
    case 'm7b5': return `On ajoute la 7e (${n}) : l’accord devient demi-diminué (ø), pilier du jazz.`;
    case 'dim7': return `La 7e diminuée (${n}) rend l’accord symétrique : il glisse vers ses voisins.`;
    case '7sus4': return `On ajoute la 7e (${n}) : une dominante suspendue, plus moderne.`;
    default: return `On ajoute ${n}.`;
  }
}

// ───────────────────────────────────────────── palier 2 : couleurs

/** La cible d'une dominante : l'accord suivant s'il est une quinte plus bas, sinon le degré du ton. */
function targetThird(dom, next, key) {
  const t = pc(dom.root + 5);
  if (next && next.root === t) return Q[next.quality].third;
  return thirdIn(t, key);
}

function colorOf(ch, key, next, diatonic) {
  const off = pc(ch.root - key.tonic);
  const ninthIn = scaleOf(key).includes(pc(ch.root + 2));
  switch (ch.quality) {
    case 'M7': return off === 0 && key.mode === 'major' ? '69' : 'M9';
    case 'm7': return !diatonic || ninthIn ? 'm9' : 'm7';
    case '7': {
      const a = analyze(ch, key);
      if (a.fn !== 'dominante') return '9';
      return targetThird(ch, next, key) === 'm' ? '7b9' : '13';
    }
    default: return ch.quality;
  }
}

function whyColor(from, to, key, fr) {
  if (from.quality === to.quality) {
    if (to.quality === 'm7') return `La 9e (${renderParts(partsAbove(to.root + 2, to.root, 1, key), fr)}) sortirait de la gamme : on reste en m7.`;
    return 'Déjà riche : on le garde tel quel.';
  }
  const n = added(from, to, key, fr);
  switch (to.quality) {
    case '69': return `Sur la tonique, le 6/9 (on ajoute ${n}) : l’accord de repos typique du piano jazz.`;
    case 'M9': case 'm9': return `On ajoute la 9e (${n}) : plus d’air, sans tension.`;
    case '13': return `La 9e et la 13e (${n}) chantent au-dessus de la 7e : la dominante « jazz » par excellence.`;
    case '7b9': return `La 9e mineure (${n}) assombrit la dominante : elle annonce un accord mineur.`;
    case '9': return `On ajoute la 9e (${n}) : la couleur blues s’adoucit.`;
    default: return `On ajoute ${n}.`;
  }
}

// ───────────────────────────────────────────── paliers 3 et 4

const isTarget = (ch, key) => {
  const a = analyze(ch, key);
  return a.kind === 'diatonique' && !['dim', 'dim7', 'm7b5'].includes(ch.quality);
};

/** Ce qu'on glisse avant `target` (déjà coloré), en venant de `prev`. */
function approach(target, prev, key, fr, kind) {
  const tName = chordName(target, key, fr);
  const minor = Q[target.quality].third === 'm';
  const off = pc(target.root - key.tonic);
  const V = { root: pc(target.root + 7), quality: minor ? '7b9' : off === 0 ? '13' : '9' };
  V.bass = V.root;
  const vName = chordName(V, key, fr);
  const items = [];
  if (off === 0 && (!prev || prev.root !== pc(target.root + 2))) {
    const ii = { root: pc(target.root + 2), quality: minor ? 'm7b5' : 'm7' };
    ii.bass = ii.root;
    items.push({ ch: ii, kind, why: `ii–V vers ${tName} : ${chordName(ii, key, fr)} puis ${vName}, l’enchaînement roi du jazz.` });
    items.push({ ch: V, kind, why: `${vName}, la dominante, se résout sur ${tName}.` });
  } else {
    const from = prev ? ` sur la fin de ${chordName(prev, key, fr)}` : '';
    items.push({ ch: V, kind, why: `${vName} est la dominante de ${tName} : glisse-le${from}, il « tire » vers ${tName}.` });
  }
  return items;
}

/**
 * Jazzifie une liste d'accords.
 * Renvoie des éléments {ch, orig, src, kind, why, name?, rootParts?, roman?, dur} ; kind :
 * same | enrichi | ajout | retour | substitution. `src` = index de l'accord d'origine (ou null), `dur` en temps.
 */
export function jazzify(chords, key, level, fr = false) {
  const base = chords.map((orig, src) => ({ ch: { ...orig }, orig, src, kind: 'same', why: '', dur: 2 }));
  if (!key || level <= 0) return base;

  // 1 — septièmes, 2 — couleurs
  for (const it of base) {
    const orig = { root: it.orig.root, quality: it.orig.quality, bass: it.orig.bass };
    const s7 = withQuality(orig, seventhOf(orig, key));
    it.ch = s7;
    it.why = whySeventh(orig, s7, key, fr);
  }
  if (level >= 2) {
    base.forEach((it, i) => {
      const diatonic = analyze(it.orig, key).kind === 'diatonique';
      const before = it.ch;
      const next = base[i + 1] && base[i + 1].ch;
      it.ch = withQuality(before, colorOf(before, key, next, diatonic));
      if (it.ch.quality !== before.quality) it.why = whyColor(before, it.ch, key, fr);
    });
  }
  base.forEach((it) => {
    const changed = it.ch.quality !== it.orig.quality || (it.ch.bass ?? it.ch.root) !== (it.orig.bass ?? it.orig.root);
    it.kind = changed ? 'enrichi' : 'same';
  });

  let out = base;

  // 3 — dominantes secondaires et ii–V
  if (level >= 3) {
    out = [];
    base.forEach((it, i) => {
      const prev = i > 0 ? base[i - 1].ch : null;
      const needs = i > 0 && isTarget(it.orig, key) && prev.root !== it.ch.root && pc(prev.root - it.ch.root) !== 7;
      if (needs) {
        const ins = approach(it.ch, prev, key, fr, 'ajout');
        const last = out[out.length - 1];
        last.dur = 1;
        ins.forEach((x) => out.push({ ...x, orig: null, src: null, dur: 1 / ins.length }));
      }
      out.push(it);
    });
    // Retour au début : si la section commence sur la tonique, un ii–V pour y revenir.
    const first = base[0], lastIt = base[base.length - 1];
    if (base.length > 1 && pc(first.ch.root - key.tonic) === 0 && isTarget(first.orig, key)
        && lastIt.ch.root !== first.ch.root && pc(lastIt.ch.root - first.ch.root) !== 7) {
      const ins = approach(first.ch, lastIt.ch, key, fr, 'retour');
      ins[0].why = 'Pour reboucler : ' + ins[0].why.charAt(0).toLowerCase() + ins[0].why.slice(1);
      lastIt.dur = 1;
      ins.forEach((x) => out.push({ ...x, orig: null, src: null, dur: 1 / ins.length }));
    }
  }

  // 4 — substitution tritonique des dominantes qui se résolvent une quinte plus bas
  if (level >= 4) {
    out.forEach((it, i) => {
      const next = out[i + 1] ? out[i + 1].ch : it.kind === 'retour' ? out[0].ch : null;
      if (!next || !DOMINANTS.includes(it.ch.quality) || next.root !== pc(it.ch.root + 5)) return;
      const dom = it.ch;
      const sub = { root: pc(dom.root + 6), quality: '9' };
      sub.bass = sub.root;
      const tn = toneNames(dom, key, fr);
      const t1 = tn.get(pc(dom.root + 4)), t2 = tn.get(pc(dom.root + 10));
      const nextRoman = analyze(next, key).roman.split('/')[0].replace(/[^♭♯IViv]/g, '');
      it.rootParts = partsAbove(sub.root, dom.root, 4, key);
      const subName = renderParts(it.rootParts, fr) + Q['9'].suf;
      it.name = subName;
      it.why = `${subName} remplace ${chordName(dom, key, fr)} : même triton (${t1}–${t2}), et la basse descend d’un demi-ton vers ${chordName(next, key, fr)}.`;
      it.roman = 'subV/' + (nextRoman || '?');
      it.ch = sub;
      it.kind = 'substitution';
    });
  }
  return out;
}

// ───────────────────────────────────────────── voicings

/**
 * Place un accord sous les doigts : la basse à la main gauche, le reste à la main droite,
 * au plus près de l'accord précédent (jeu lié). Renvoie des notes MIDI, basse en premier.
 */
export function voice(ch, prevUpper = null) {
  const q = Q[ch.quality];
  const bassPc = pc(ch.bass ?? ch.root);
  const bass = 38 + pc(bassPc - 38);
  let tones = q.iv.map((x) => pc(ch.root + x)).filter((p) => p !== bassPc);
  if (tones.length < 3 && bassPc !== pc(ch.root)) tones = q.iv.map((x) => pc(ch.root + x));
  if (tones.length < 3 && !tones.includes(pc(ch.root))) tones.unshift(pc(ch.root));
  if (tones.length > 4) tones = tones.filter((p) => p !== pc(ch.root + 7));
  if (tones.length > 4) tones = tones.slice(-4);
  tones = [...new Set(tones)].sort((a, b) => a - b);

  let best = null;
  for (let r = 0; r < tones.length; r++) {
    const rot = [...tones.slice(r), ...tones.slice(0, r)];
    for (let start = 53; start <= 67; start++) {
      if (pc(start) !== rot[0]) continue;
      const notes = [start];
      for (const p of rot.slice(1)) { let n = notes[notes.length - 1] + 1; while (pc(n) !== p) n++; notes.push(n); }
      const mean = notes.reduce((s, n) => s + n, 0) / notes.length;
      let cost;
      if (prevUpper && prevUpper.length) {
        cost = notes.reduce((s, n) => s + Math.min(...prevUpper.map((m) => Math.abs(m - n))), 0)
          + prevUpper.reduce((s, m) => s + Math.min(...notes.map((n) => Math.abs(m - n))), 0) * 0.5;
      } else cost = Math.abs(mean - 64);
      if (notes[0] - bass < 3) cost += 6; // trop serré contre la basse
      if (!best || cost < best.cost) best = { notes, cost };
    }
  }
  return [bass, ...(best ? best.notes : [])];
}

/** Voicings d'une suite d'accords, chacun lié au précédent. */
export function voiceAll(chords) {
  let prev = null;
  return chords.map((ch) => { const v = voice(ch, prev); prev = v.slice(1); return v; });
}

/**
 * L'accord joué correspond-il à la cible ? Toutes ses notes doivent appartenir à la cible,
 * avec au moins trois notes et la tierce et la septième (ou la sixte) : la quinte, la
 * fondamentale ou la 9e peuvent manquer, comme dans les voicings de pianiste.
 */
export function matches(midis, target) {
  const held = [...new Set(midis.map(pc))];
  const tp = chordPcs(target);
  if (held.length < 3 || !held.every((p) => tp.includes(p))) return false;
  const guide = Q[target.quality].iv.filter((x) => [3, 4, 9, 10, 11].includes(x) && !(x === 9 && Q[target.quality].iv.includes(10)));
  return guide.map((x) => pc(target.root + x)).every((p) => held.includes(p));
}
