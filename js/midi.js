// Clavier MIDI : notes tenues et pédales, via Web MIDI (Chrome, y compris sur Android en USB).

const held = new Set();
const listeners = { notes: [], pedal: [], status: [] };
let status = 'off'; // off | waiting | ready | none | denied | unsupported
const pedalDown = {};

export const on = (evt, fn) => listeners[evt].push(fn);
const emit = (evt, ...a) => listeners[evt].forEach((fn) => fn(...a));
const setStatus = (s, names = []) => { status = s; emit('status', s, names); };

export const heldNotes = () => [...held].sort((a, b) => a - b);
export const getStatus = () => status;

/** Pour le clavier à l'écran : même circuit que les vraies touches. */
export function toggleNote(n) {
  if (held.has(n)) held.delete(n); else held.add(n);
  emit('notes', heldNotes(), held.has(n) ? 'on' : 'off');
}
export function releaseAll() { held.clear(); emit('notes', [], 'off'); }

function handle(e) {
  const [st, d1, d2] = e.data;
  const type = st & 0xf0;
  if (type === 0x90 && d2 > 0) { held.add(d1); emit('notes', heldNotes(), 'on'); }
  else if (type === 0x80 || (type === 0x90 && d2 === 0)) { held.delete(d1); emit('notes', heldNotes(), 'off'); }
  else if (type === 0xb0 && (d1 === 64 || d1 === 66 || d1 === 67)) {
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
      access.inputs.forEach((input) => { input.onmidimessage = handle; names.push(input.name); });
      setStatus(names.length ? 'ready' : 'none', names);
    };
    access.onstatechange = bind;
    bind();
  } catch (err) {
    setStatus('denied');
  }
}
