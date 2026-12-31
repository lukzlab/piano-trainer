// La boussole : cercle des quintes, zone de la tonalité, accord joué et trajet de la grille.
import { pc, fifthsPos, chordName, analyze, spell, keyName, QUALITIES } from './theory.js';

const TH = Object.fromEntries(QUALITIES.map((q) => [q.id, q.third]));
const C = 150, R1 = 146, R2 = 104, R3 = 66;

const polar = (r, deg) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [C + r * Math.cos(a), C + r * Math.sin(a)];
};
function arc(ri, ro, a0, a1) {
  const [x1, y1] = polar(ro, a0), [x2, y2] = polar(ro, a1), [x3, y3] = polar(ri, a1), [x4, y4] = polar(ri, a0);
  return `M${x1} ${y1}A${ro} ${ro} 0 0 1 ${x2} ${y2}L${x3} ${y3}A${ri} ${ri} 0 0 0 ${x4} ${y4}Z`;
}

/** Où se place un accord sur le cercle : anneau extérieur (tierce majeure) ou intérieur (tierce mineure). */
export function slot(ch) {
  const minor = TH[ch.quality] === 'm';
  return { ring: minor ? 'in' : 'out', pos: fifthsPos(minor ? ch.root + 3 : ch.root) };
}

const center = ({ ring, pos }) => polar(ring === 'out' ? (R1 + R2) / 2 : (R2 + R3) / 2, pos * 30);

/**
 * @param key   tonalité ou null
 * @param live  accord joué (ou null)
 * @param path  accords de la section en cours, dans l'ordre
 * @param mastery  {"0M": 0..4, "9m": …} : colore chaque tonalité selon sa maîtrise (écran Progrès)
 * @param center   {name, sub} : texte du centre à la place de la tonalité
 */
export function renderWheel({ key, live, path = [], fr = false, mastery = null, center: mid = null, homes = null, target = null }) {
  const rel = key ? (key.mode === 'minor' ? pc(key.tonic + 3) : key.tonic) : null;
  const p0 = rel === null ? null : fifthsPos(rel);
  const inZone = (pos) => p0 !== null && [-1, 0, 1].some((d) => pc(p0 + d) === pos);
  const liveSlot = live ? slot(live) : null;
  const targetSlot = target ? slot(target) : null; // l'accord demandé
  let s = `<svg viewBox="-13 -13 326 326" class="wheel" role="img" aria-label="Cercle des quintes">`;
  let labels = ''; // dessinés après le trajet, pour rester lisibles

  for (let i = 0; i < 12; i++) {
    for (const ring of ['out', 'in']) {
      const ch = ring === 'out' ? { root: pc(7 * i), quality: 'maj' } : { root: pc(7 * i + 9), quality: 'm' };
      const isLive = liveSlot && liveSlot.ring === ring && liveSlot.pos === i;
      const isTarget = targetSlot && targetSlot.ring === ring && targetSlot.pos === i;
      const zone = inZone(i);
      const a = key && zone ? analyze(ch, key) : null;
      const isTonic = key && ch.root === key.tonic && (key.mode === 'minor') === (ring === 'in');
      const ms = mastery ? ' ms' + (mastery[ch.root + (ring === 'in' ? 'm' : 'M')] || 0) : '';
      const home = homes ? (homes.includes(pc(7 * i)) ? ' home' : ' away') : '';
      const cls = ['seg', ring, zone ? 'zone' : '', isTonic ? 'tonic' : '', isLive ? 'live' : '', isTarget ? 'target' : ''].join(' ') + ms + home;
      const [ri, ro] = ring === 'out' ? [R2, R1] : [R3, R2];
      s += `<path class="${cls}" d="${arc(ri + 1, ro - 1, i * 30 - 15 + 0.6, i * 30 + 15 - 0.6)}" data-root="${ch.root}" data-quality="${ch.quality}"/>`;
      const [x, y] = center({ ring, pos: i });
      // Dans la zone du ton : écrit selon la tonalité. Ailleurs : le nom usuel (E♭, pas D♯).
      const label = zone && key ? chordName(ch, key, fr)
        : keyName({ tonic: ch.root, mode: ring === 'in' ? 'minor' : 'major' }, fr).split(' ')[0] + (ring === 'in' ? 'm' : '');
      if (a) {
        labels += `<text class="deg ${isTonic || isLive ? 'on' : ''}" x="${x}" y="${y - 10}">${a.roman}</text>`;
        labels += `<text class="lbl ${ring} ${isTonic || isLive ? 'on' : ''} zone" x="${x}" y="${y + 5}">${label}</text>`;
      } else {
        labels += `<text class="lbl ${ring} ${isLive ? 'on' : ''}" x="${x}" y="${y}">${label}</text>`;
      }
    }
  }

  // Trajet de la section : une ligne d'un accord au suivant.
  const pts = path.filter(Boolean).map((ch) => center(slot(ch)));
  if (pts.length > 1) {
    const d = pts.map(([x, y], i) => (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1)).join('');
    s += `<path class="trail" d="${d}"/>`;
    pts.forEach(([x, y], i) => { s += `<circle class="trail-dot${i === pts.length - 1 ? ' last' : ''}" cx="${x}" cy="${y}" r="${i === pts.length - 1 ? 4.5 : 3}"/>`; });
  }

  s += labels;

  // Tout autour : l'armure de chaque tonalité (la même pour le majeur et sa relative mineure).
  for (let i = 0; i < 12; i++) {
    const [x, y] = polar(R1 + 8, i * 30);
    const sig = i === 0 ? '0' : i < 6 ? i + '♯' : i === 6 ? '6♯/6♭' : 12 - i + '♭';
    s += `<text class="sig${p0 === i ? ' on' : ''}" x="${x.toFixed(1)}" y="${y.toFixed(1)}">${sig}</text>`;
  }

  // Au centre : la tonalité, le nord de la boussole.
  if (mid) {
    s += `<text class="center-name" x="${C}" y="${C - 2}">${mid.name}</text>`;
    s += `<text class="center-sub" x="${C}" y="${C + 18}">${mid.sub}</text>`;
  } else if (key) {
    s += `<text class="center-name" x="${C}" y="${C - 2}">${spell(key.tonic, key, fr)}</text>`;
    s += `<text class="center-sub" x="${C}" y="${C + 18}">${key.mode === 'minor' ? 'mineur' : 'majeur'}</text>`;
  } else {
    s += `<text class="center-hint" x="${C}" y="${C + 4}">tonalité ?</text>`;
  }
  return s + '</svg>';
}
