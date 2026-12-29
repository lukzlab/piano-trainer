// Petit son de piano synthétisé, pour faire entendre un accord de la grille.

let ctx = null;
const getCtx = () => {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
};

function note(midi, when, dur, vol = 0.35) {
  const c = getCtx();
  const freq = 440 * Math.pow(2, (midi - 69) / 12);
  const master = c.createGain();
  master.gain.setValueAtTime(0, when);
  master.gain.linearRampToValueAtTime(vol, when + 0.01);
  master.gain.exponentialRampToValueAtTime(vol * 0.5, when + 0.1);
  master.gain.exponentialRampToValueAtTime(0.001, when + dur);
  master.connect(c.destination);
  [[1, 0.6], [2, 0.25], [3, 0.1], [4, 0.05]].forEach(([h, g]) => {
    const o = c.createOscillator();
    const gn = c.createGain();
    o.type = 'sine';
    o.frequency.value = freq * h;
    gn.gain.value = g;
    o.connect(gn); gn.connect(master);
    o.start(when); o.stop(when + dur + 0.1);
  });
}

export function playChord(midis, dur = 1.8, at = 0) {
  const t = getCtx().currentTime + 0.03 + at;
  midis.forEach((m, i) => note(m, t + i * 0.02, dur, 0.3 / Math.sqrt(midis.length)));
}

/**
 * Joue une suite d'accords [{midis, dur}] (durée en secondes) et prévient à chaque accord.
 * Renvoie une fonction qui arrête la lecture.
 */
export function playSequence(steps, onStep, onEnd) {
  const timers = [];
  let at = 0;
  steps.forEach((s, i) => {
    playChord(s.midis, s.dur + 0.4, at);
    timers.push(setTimeout(() => onStep && onStep(i), at * 1000));
    at += s.dur;
  });
  timers.push(setTimeout(() => onEnd && onEnd(), at * 1000));
  return () => {
    timers.forEach(clearTimeout);
    if (ctx) { ctx.close(); ctx = null; } // coupe aussi les notes déjà programmées
    onEnd && onEnd();
  };
}

/** Petite fanfare de réussite : objectif du jour, étape validée, badge, niveau. */
export function playChime(kind = 'goal') {
  const c = getCtx();
  const t = c.currentTime + 0.03;
  const notes = { goal: [84, 88, 91], level: [79, 84, 88, 91, 96], badge: [88, 91, 96] }[kind] || [84, 88, 91];
  notes.forEach((m, i) => note(m, t + i * 0.09, 0.9, 0.12));
}
