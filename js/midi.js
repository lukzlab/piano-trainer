// Clavier MIDI : notes tenues et pédales, via Web MIDI (Chrome, y compris sur Android en USB).
//
// Un clavier arrangeur envoie souvent plusieurs « pistes » sur sa prise MIDI, chacune sur son canal :
// ta main, un son superposé (souvent une octave plus haut), l'harmonie, l'accompagnement… On n'écoute
// que la source où tu joues (celle qui reçoit le plus de notes), sinon des notes fantômes s'ajoutent.
// Une source = une entrée MIDI et un canal (« 1:1 » : première entrée, canal 1).

const held = new Map(); // source → notes tenues ; 'screen' pour le clavier à l'écran
const counts = {}; // source → nombre de notes reçues
const recent = []; // derniers messages, pour le diagnostic
const listeners = { notes: [], pedal: [], status: [] };
let status = 'off'; // off | waiting | ready | none | denied | unsupported
const pedalDown = {};

export const on = (evt, fn) => listeners[evt].push(fn);
const emit = (evt, ...a) => listeners[evt].forEach((fn) => fn(...a));
const setStatus = (s, names = []) => { status = s; emit('status', s, names); };
const set = (src) => { if (!held.has(src)) held.set(src, new Set()); return held.get(src); };

/** La source où tu joues : celle qui a reçu le plus de notes. */
export function mainSource() {
  let best = null;
  for (const [src, n] of Object.entries(counts)) if (best === null || n > counts[best]) best = src;
  return best;
}

export const heldNotes = () => {
  const m = mainSource();
  const all = new Set([...(held.get('screen') || []), ...(m !== null ? held.get(m) || [] : [])]);
  return [...all].sort((a, b) => a - b);
};
export const getStatus = () => status;

/** Pour le diagnostic : notes reçues par source, source retenue, derniers messages. */
export const stats = () => ({ counts: { ...counts }, main: mainSource(), recent: recent.slice() });

/** Pour le clavier à l'écran : même circuit que les vraies touches. */
export function toggleNote(n) {
  const s = set('screen');
  const was = s.has(n);
  if (was) s.delete(n); else s.add(n);
  emit('notes', heldNotes(), was ? 'off' : 'on');
}
export function releaseAll() { held.clear(); emit('notes', [], 'off'); }

function handle(port, e) {
  const [st, d1, d2] = e.data;
  const type = st & 0xf0;
  const src = port + ':' + ((st & 0x0f) + 1);
  if (type === 0x90 || type === 0x80) {
    recent.push([src, d1, type === 0x90 && d2 > 0 ? 'on' : 'off']);
    if (recent.length > 16) recent.shift();
  }
  if (type === 0x90 && d2 > 0) {
    counts[src] = (counts[src] || 0) + 1;
    set(src).add(d1);
    if (src === mainSource()) emit('notes', heldNotes(), 'on');
  } else if (type === 0x80 || (type === 0x90 && d2 === 0)) {
    set(src).delete(d1);
    if (src === mainSource()) emit('notes', heldNotes(), 'off');
  } else if (type === 0xb0 && (d1 === 64 || d1 === 66 || d1 === 67)) {
    const down = d2 >= 64;
    if (down && !pedalDown[d1]) emit('pedal', d1);
    pedalDown[d1] = down;
  }
}

export async function start() {
  if (!navigator.requestMIDIAccess) { setStatus('unsupported'); return; }
  setStatus('waiting');
  try {
    const access = await navigator.requestMIDIAccess();
    const bind = () => {
      const names = [];
      let i = 0;
      access.inputs.forEach((input) => { const port = ++i; input.onmidimessage = (e) => handle(port, e); names.push(input.name); });
      setStatus(names.length ? 'ready' : 'none', names);
    };
    access.onstatechange = bind;
    bind();
  } catch (err) {
    setStatus('denied');
  }
}
