// Piano Lab — étudier un morceau à partir de sa vidéo : on joue ce qu'on entend,
// l'appli nomme l'accord, le situe dans la tonalité et le range dans la grille.
import * as T from './theory.js';
import * as midi from './midi.js';
import * as store from './store.js';
import { Player, parseVideoId, parsePlaylistId } from './youtube.js';
import { renderWheel } from './wheel.js';
import { playChord, playSequence, playChime } from './audio.js';
import * as G from './game.js';
import * as sync from './sync.js';
import * as J from './jazz.js';
import { EXAMPLES } from './examples.js';
import * as D from './drills.js';
import * as P from './path.js';
import * as C from './challenges.js';
import * as F from './free.js';
import { memoEntries, searchMemo } from './memo.js';
import * as AN from './analysis.js';

const $ = (sel, el = document) => el.querySelector(sel);
const app = $('#app');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fr = () => store.settings().fr;

const SECTION_NAMES = ['Intro', 'Couplet', 'Pré-refrain', 'Refrain', 'Pont', 'Solo', 'Outro'];
const PEDALS = [['lm', [67, 66], 'Pédale gauche ou milieu'], ['l', [67], 'Pédale gauche'], ['m', [66], 'Pédale du milieu'], ['s', [64], 'Pédale de sustain'], ['0', [], 'Aucune']];
const OLD_PEDAL = { 67: 'lm', 66: 'm', 64: 's', 0: '0' }; // anciens réglages (un seul numéro)
function pedalOpt() {
  const st = store.settings();
  if (typeof st.pedal === 'number') { st.pedal = OLD_PEDAL[st.pedal] || 'lm'; store.save(); }
  return PEDALS.find((p) => p[0] === st.pedal) || PEDALS[0];
}
const FN_CLASS = { tonique: 'fn-t', 'sous-dominante': 'fn-sd', dominante: 'fn-d' };

const state = {
  view: null,
  song: null,
  player: null,
  section: 0,
  selected: null, // {s, i}
  live: null,
  held: [],
  tick: null,
  hint: [], // touches à allumer sur le clavier (accord choisi ou en lecture)
  hintNames: null, // leur nom, écrit depuis la fondamentale de l'accord
  stop: null, // arrête la lecture de la section
  playing: null, // {s, i} accord en cours de lecture
  ok: null, // {s, i} accord réussi au clavier
  plays: 0, // compteur des accords et notes joués
  armedAt: 0, // l'accord visé doit être joué après ce compte (pas déjà tenu)
  scaleMode: false, // la carte du haut cherche la gamme au lieu de nommer l'accord
  played: [], // dernières notes jouées, pour deviner la gamme
};
const level = () => (state.song && songKey(state.song) ? store.settings().level || 0 : 0);
const BEAT = 0.75; // secondes par temps à l'écoute

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('show'), 1800);
}

// ───────────────────────────────────────────── jeu : points, objectif du jour, badges

const goal = () => store.settings().goal || 100;
const agg = () => G.aggregate(store.allStats());
const todayXp = () => agg().days[D.dayOf()]?.xp || 0;
const gameCtx = () => G.badgeContext({ stats: store.allStats(), history: store.history(), path: store.pathProgress(), challenges: store.challenges(), songs: store.songs(), goal: goal(), chrono: store.chronos() });

/** Anneau de progression (objectif du jour). */
function ring(pct, size = 44, stroke = 5) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, p = Math.max(0, Math.min(1, pct || 0)), h = size / 2;
  return `<svg class="ring ${p >= 1 ? 'full' : ''}" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">
    <circle cx="${h}" cy="${h}" r="${r}" class="ring-bg" stroke-width="${stroke}"/>
    <circle cx="${h}" cy="${h}" r="${r}" class="ring-fg" stroke-width="${stroke}" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${(c * (1 - p)).toFixed(1)}" transform="rotate(-90 ${h} ${h})"/></svg>`;
}

/** Badges déjà annoncés (la première fois : ceux déjà gagnés, sans fanfare). */
function seenBadges() {
  const st = store.settings();
  if (!Array.isArray(st.seenBadges)) { st.seenBadges = G.earnedBadges(gameCtx()); store.save(); }
  return st.seenBadges;
}

/** Une grande annonce en haut de l'écran, avec une petite fanfare. Les suivantes attendent leur tour. */
function celebrate(icon, title, sub, kind) {
  const q = (celebrate.q ||= []);
  q.push({ icon, title, sub, kind });
  if (q.length === 1) showCelebration();
}
function showCelebration() {
  const c = celebrate.q[0];
  if (!c) return;
  let el = $('#celebrate');
  if (!el) { el = document.createElement('div'); el.id = 'celebrate'; document.body.appendChild(el); }
  el.innerHTML = `<div class="cel-icon">${c.icon}</div><div class="cel-txt"><b>${esc(c.title)}</b>${c.sub ? `<small>${esc(c.sub)}</small>` : ''}</div>`;
  el.className = 'show ' + c.kind;
  if (store.settings().sfx !== false) { try { playChime(c.kind); } catch (e) { /* pas de son : tant pis */ } }
  setTimeout(() => { el.className = ''; setTimeout(() => { celebrate.q.shift(); showCelebration(); }, 400); }, 2600);
}

/** Ajoute des points (et une réponse aux compteurs), puis fête ce qui vient d'être franchi. */
function addXp(entry) {
  const before = agg();
  const day = D.dayOf();
  const had = before.days[day]?.xp || 0;
  const lvl = G.levelOf(before.xp).n;
  const seen = seenBadges();
  store.award(day, entry);
  const after = agg();
  const now = after.days[day]?.xp || 0;
  if (state.drill) state.drill.gained = (state.drill.gained || 0) + (entry.xp || 0);
  if (had < goal() && now >= goal()) celebrate('🎯', 'Objectif du jour atteint', now + ' points aujourd’hui', 'goal');
  const L = G.levelOf(after.xp);
  if (L.n > lvl) celebrate('⬆️', 'Niveau ' + L.n + ' · ' + L.title, G.titleOf(lvl) !== L.title ? 'Nouveau titre !' : 'Tu passes un cap !', 'level');
  const got = G.earnedBadges(gameCtx()).filter((id) => !seen.includes(id));
  for (const id of got) {
    const b = G.BADGES.find((x) => x.id === id);
    celebrate(b.icon, 'Badge : ' + b.title, b.desc, 'badge');
    seen.push(id);
    if (state.drill) (state.drill.badges ||= []).push(id);
  }
  if (got.length) store.save();
  renderGameBar();
}

/** Une réponse : des points selon qu'elle est juste du premier coup, et la série en cours. */
function gain({ clean, solved = true, key = null, xp, step = null }) {
  state.combo = clean ? (state.combo || 0) + 1 : 0;
  const pts = !solved ? 0 : xp ?? G.roundXp(clean, state.combo, !!state.drill?.daily);
  addXp({ xp: pts, clean, solved, key, combo: state.combo, step });
  if (pts) floatXp(pts);
  return pts;
}

/** Le « +12 » qui s'envole après une bonne réponse. */
function floatXp(n) {
  const host = $('.drill-main');
  if (!host) return;
  const el = document.createElement('div');
  el.className = 'xp-float' + (state.combo >= 3 ? ' hot' : '');
  el.textContent = '+' + n + (state.combo >= 3 ? '  🔥 ' + state.combo : '');
  host.appendChild(el);
  setTimeout(() => el.remove(), 1400);
}

/** Dans la barre du haut d'une séance : l'objectif du jour qui se remplit, et la série. */
function renderGameBar() {
  const el = $('#xp-chip');
  if (!el) return;
  const t = todayXp();
  el.innerHTML = `${ring(t / goal(), 30, 4)}<span><b>${t}</b>/${goal()}</span>${state.combo >= 3 ? `<em>🔥 ${state.combo}</em>` : ''}`;
  el.title = 'Objectif du jour : ' + goal() + ' points';
}

const fmtTime = (s) => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const allChords = (song) => song.sections.flatMap((s) => s.chords);
const songKey = (song) => song.key || T.guessKeys(allChords(song))[0] || null;

function fnClass(a) {
  if (!a) return '';
  if (a.kind === 'diatonique') return FN_CLASS[a.fn] || 'fn-t';
  return a.kind === 'dominante-secondaire' ? 'fn-sec' : 'fn-col';
}
const fnLabel = (a) => (a.kind === 'diatonique' ? a.fn : a.kind === 'dominante-secondaire' ? 'dominante secondaire' : a.kind);

/** Chiffre romain réduit à l'essentiel, pour comparer les formes entre morceaux. */
function coreRoman(ch, key) {
  const a = T.analyze(ch, key);
  if (a.roman.includes('/')) return 'V/' + a.roman.split('/')[1];
  const m = a.roman.match(/^[♭♯]?(VII|VI|V|IV|III|II|I|vii|vi|v|iv|iii|ii|i)/);
  const dim = ['dim', 'dim7', 'm7b5'].includes(ch.quality) ? '°' : '';
  return (m ? m[0] : a.roman) + dim;
}

function sectionRomans(sec, key) {
  const out = [];
  for (const ch of sec.chords) { const r = coreRoman(ch, key); if (out[out.length - 1] !== r) out.push(r); }
  return out;
}

// ───────────────────────────────────────────── MIDI

const COMPASS_BTN = '<button class="reload-btn compass-btn" data-compass title="La boussole, sur tous les écrans" aria-label="Ouvrir la boussole">🧭</button>';

let settleTimer = null;
midi.on('notes', (notes, kind) => {
  const before = new Set(state.held);
  state.held = notes;
  clearTimeout(settleTimer);
  if (kind === 'on') {
    state.plays++;
    notes.filter((n) => !before.has(n)).forEach((n) => state.played.push(n));
    if (state.played.length > 48) state.played.splice(0, state.played.length - 48);
    if (state.scaleMode && state.view === 'song') { renderLive(); renderWheelBox(); }
    const ch = T.identifyChord(notes);
    if (ch) setLive(ch);
    checkTarget();
  } else if (notes.length >= 3) {
    // Une note relâchée en gardant les autres (jeu lié) : si la main reste posée, c'est le nouvel accord.
    settleTimer = setTimeout(() => {
      const ch = T.identifyChord(midi.heldNotes());
      if (ch && midi.heldNotes().length >= 3) { state.plays++; setLive(ch); checkTarget(); if (state.view === 'drill') drillNotes('settle'); }
    }, 250);
  }
  if (kind === 'on') state.whereNotes = notes.slice(); // ce qu'il a posé : reste affiché quand il lâche
  if (state.view === 'song') { renderKeys(); if (store.settings().where) renderWheelBox(); }
  if (state.view === 'drill') drillNotes(kind);
  if (state.view === 'free') { renderKeys(); if (kind === 'on') freeNotes(notes.filter((n) => !before.has(n))); }
  renderNow(notes);
  if (kind === 'on' && state.an) anPlayed(notes);
  if (kind === 'on') state.pocketTap = null;
  renderPocket();
});
midi.on('pedal', (cc) => {
  if (!pedalOpt()[1].includes(cc)) return;
  if (state.view === 'song') addLive();
  if (state.view === 'drill') drillPedal();
  if (state.view === 'free') freePedal();
});
midi.on('status', () => { const el = $('.midi-dot'); if (el) renderMidiDot(el); });

// ───────────────────────────────────────────── bandeau « ce que tu joues », au-dessus du piano
let nowTimer = null;
function nowKey() {
  if (state.view === 'song' && state.song) return songKey(state.song);
  const d = state.drill;
  if (state.view === 'drill' && d) return (d.data && d.data.key) || null;
  const f = state.free;
  if (state.view === 'free' && f) return f.kind === 'impro' ? F.improKey(f.round) : f.home;
  return null;
}
function renderNow(notes) {
  let el = document.getElementById('now');
  const keys = $('#keys');
  if (!keys || !['song', 'drill', 'free'].includes(state.view)) { if (el) el.classList.remove('show'); return; }
  // Le bandeau vit dans le même cadre que le clavier, posé juste au-dessus de lui.
  const box = keys.parentElement;
  if (!el || el.parentElement !== box) {
    if (el) el.remove();
    el = document.createElement('div'); el.id = 'now'; el.setAttribute('aria-live', 'polite');
    if (getComputedStyle(box).position === 'static') box.style.position = 'relative';
    box.appendChild(el);
  }
  clearTimeout(nowTimer);
  if (!notes.length) { nowTimer = setTimeout(() => el.classList.remove('show'), 1500); return; }
  const k = nowKey();
  const ref = k || { tonic: 0, mode: 'major' };
  const ch = notes.length >= 2 ? T.identifyChord(notes) : null;
  const named = ch && k ? T.nameInKey(ch, k) : ch;
  // Les notes s'écrivent comme dans l'accord reconnu (G♯m7 : Sol♯ Si Ré♯ Fa♯), sinon selon la tonalité.
  const tn = named ? T.toneNames(named, k, fr()) : null;
  const names = notes.map((n) => (tn && tn.get(T.pc(n))) || T.spell(T.pc(n), ref, fr()));
  el.innerHTML = (named ? `<b>${esc(T.chordName(named, k, fr()))}</b>` : '')
    + `<span>${names.map((x, i) => `<i class="${i === 0 && notes.length > 1 ? 'low' : ''}">${esc(x)}</i>`).join('')}</span>`;
  const kr = keys.getBoundingClientRect(), br = box.getBoundingClientRect();
  el.style.left = (kr.left - br.left + kr.width / 2) + 'px';
  el.style.bottom = (br.bottom - kr.top + 10) + 'px';
  el.classList.add('show');
}

function setLive(ch) {
  if (state.song) ch = T.nameInKey(ch, songKey(state.song));
  const same = state.live && state.live.root === ch.root && state.live.quality === ch.quality && state.live.bass === ch.bass;
  state.live = ch;
  if (!same && state.view === 'song') { renderLive(); renderWheelBox(); }
  if (!same && state.view === 'drill') renderStrip();
  if (!same) renderPocket();
}

/** L'accord choisi dans la grille est-il celui que tu joues ? Si oui, on passe au suivant. */
function checkTarget() {
  const sel = state.selected;
  if (state.view !== 'song' || !sel || !state.items) return;
  const it = state.items[sel.s] && state.items[sel.s][sel.i];
  if (!it || state.plays <= state.armedAt || !J.matches(state.held, it.ch)) return;
  const key = songKey(state.song);
  state.ok = { ...sel };
  state.armedAt = state.plays;
  const next = nextItem(sel);
  if (next) {
    state.selected = next;
    state.section = next.s;
    setHint(state.items[next.s][next.i]);
    toast('✓ ' + itemName(it, key) + '   ·   ensuite : ' + itemName(state.items[next.s][next.i], key));
  } else toast('✓ ' + itemName(it, key) + ' : tout est joué, bravo !');
  renderGrid(); renderWheelBox(); renderKeys();
}

/** L'accord qui suit dans la grille (en passant à la section suivante), ou null à la fin. */
function nextItem({ s, i }) {
  if (i + 1 < state.items[s].length) return { s, i: i + 1 };
  for (let k = s + 1; k < state.items.length; k++) if (state.items[k].length) return { s: k, i: 0 };
  return null;
}

/** S'exercer : on vise le premier accord du morceau, puis chaque accord juste passe au suivant. */
function practice() {
  const s = state.items.findIndex((x) => x.length);
  if (s < 0) { toast('La grille est vide'); return; }
  state.section = s;
  state.selected = { s, i: 0 };
  state.ok = null;
  state.armedAt = state.plays;
  setHint(state.items[s][0]);
  toast('Joue les accords dans l’ordre : chaque accord juste passe au suivant');
  renderGrid(); renderWheelBox(); renderKeys();
}

function renderMidiDot(el) {
  const s = midi.getStatus();
  const txt = { ready: 'Clavier MIDI', none: 'Pas de clavier', denied: 'MIDI refusé', unsupported: 'MIDI indisponible', waiting: 'MIDI…', off: 'MIDI' }[s];
  el.className = 'midi-dot ' + s;
  el.textContent = txt;
  el.title = s === 'unsupported' ? 'Ce navigateur ne lit pas le MIDI : utilise Chrome.' : '';
}

// ───────────────────────────────────────────── bibliothèque

function showLibrary() {
  leaveSong();
  state.drill = null;
  state.view = 'library';
  const list = store.songs();
  const cards = list.map((s) => {
    const key = songKey(s);
    const n = allChords(s).length;
    const romans = key ? s.sections.filter((x) => x.chords.length).map((x) => x.name + ' : ' + sectionRomans(x, key).join(' ')).join('   ·   ') : '';
    return `<div class="song-card" data-open="${s.id}" role="button" tabindex="0">
      ${s.videoId ? `<img src="https://i.ytimg.com/vi/${esc(s.videoId)}/mqdefault.jpg" alt="" loading="lazy">` : '<div class="thumb-none">♪</div>'}
      <div style="min-width:0">
        <div class="song-title">${esc(s.title)}</div>
        <div class="song-meta">${key ? T.keyName(key, fr()) : 'tonalité à trouver'} · ${n} accord${n > 1 ? 's' : ''}</div>
        ${romans ? `<div class="song-romans">${esc(romans)}</div>` : ''}
      </div>
      <button class="song-del" data-del="${s.id}" aria-label="Supprimer">✕</button>
    </div>`;
  }).join('');

  const tab = TABS.some((t) => t[0] === store.settings().tab) ? store.settings().tab : 'today';
  const songsTab = `<form class="new-song finder" id="new-song">
      <input id="yt-link" type="search" enterkeyhint="search" placeholder="Cherche un morceau, ou colle un lien YouTube" autocomplete="off">
      <button class="btn primary">Chercher</button>
      <button type="button" class="btn" data-playlist title="Les vidéos de ta playlist YouTube">📺 Ma playlist</button>
      <button type="button" class="btn" id="b-blank" title="Un morceau sans vidéo, pour explorer librement">Partir de zéro</button>
    </form>
    <div class="results" id="lib-results" hidden></div>
    <div class="lib-cols">
      <div>
        <div class="h2">Mes morceaux</div>
        ${cards || `<div class="empty">Aucun morceau pour l’instant.<br>Cherche une vidéo que tu veux apprendre : tu joueras les accords en l’écoutant, et l’appli les notera pour toi.</div>`}
        ${renderExamples()}
      </div>
      <div>${renderForms()}</div>
    </div>`;
  const body = tab === 'today' ? renderToday() : tab === 'learn' ? renderPathCard()
    : tab === 'defis' ? renderChallengesCard() : tab === 'progres' ? renderProgress() : songsTab;
  const LV = G.levelOf(agg().xp);

  app.innerHTML = `<div class="library">
    <div class="lib-head">
      <div class="brand">Piano <em>Lab</em></div>
      <nav class="tabs" role="tablist">${TABS.map(([id, label]) => `<button class="tab ${id === tab ? 'on' : ''}" data-tab="${id}" role="tab">${label}</button>`).join('')}</nav>
      <div class="lib-tools">
        <button class="lvl-chip" data-go="progres" title="Objectif du jour et niveau">${ring(todayXp() / goal(), 26, 3)}<span>Niv. <b>${LV.n}</b></span></button>
        <span class="midi-dot"></span>${COMPASS_BTN}<button class="reload-btn" data-reload title="Recharger l’appli (dernière version)" aria-label="Recharger l’appli">⟳</button>
        <button class="btn small ghost" id="b-memo" title="Mémo : la théorie de rappel">📖 Mémo</button>
        <button class="btn small ghost" id="b-settings" aria-label="Réglages">⚙</button>
      </div>
      <div class="settings-pop" id="settings-pop" hidden>
        <button class="btn small" id="b-notation">Notes : ${fr() ? 'Do Ré Mi' : 'C D E'}</button>
        <button class="btn small" id="b-pedal">Ajout : ${pedalOpt()[2].toLowerCase()}</button>
        <button class="btn small" id="b-goal">Objectif : ${goal()} points/jour</button>
        <button class="btn small" id="b-sfx">Sons de réussite : ${store.settings().sfx === false ? 'non' : 'oui'}</button>
        <button class="btn small" id="b-sync">☁ Mes appareils</button>
        <button class="btn small" id="b-mididiag">🎹 Diagnostic MIDI</button>
        <div class="midi-diag" id="midi-diag" hidden></div>
        <button class="btn small" id="b-export">Sauvegarder</button>
        <label class="btn small">Restaurer<input type="file" accept="application/json" id="b-import" hidden></label>
      </div>
    </div>
    <div class="tab-body tab-${tab}">${body}</div>
  </div>`;

  bindFree(app);
  app.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => { store.settings().tab = b.dataset.tab; store.save(); showLibrary(); }; });
  $('#b-memo').onclick = () => { location.hash = '#/memo'; };
  $('#b-settings').onclick = () => { const p = $('#settings-pop'); p.hidden = !p.hidden; };
  bindToday();
  renderMidiDot($('.midi-dot'));
  if ($('#new-song')) bindFinder($('#new-song'), $('#lib-results'), (v) => studyVideo(v.id, v.title));
  if ($('#b-blank')) $('#b-blank').onclick = () => {
    const d = new Date();
    const song = store.addSong({ title: 'Exploration du ' + d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }), free: true });
    location.hash = '#/morceau/' + song.id;
  };
  app.querySelectorAll('[data-example]').forEach((el) => {
    el.onclick = () => {
      const ex = EXAMPLES.find((x) => x.id === el.dataset.example);
      const song = store.addSong({ title: ex.title, videoId: null, key: ex.key, example: ex.id, sections: ex.sections });
      location.hash = '#/morceau/' + song.id;
    };
  });
  app.querySelectorAll('[data-open]').forEach((el) => {
    el.onclick = (e) => { if (!e.target.closest('[data-del]')) location.hash = '#/morceau/' + el.dataset.open; };
  });
  app.querySelectorAll('[data-del]').forEach((el) => {
    el.onclick = () => {
      const s = store.getSong(el.dataset.del);
      if (confirm('Supprimer « ' + s.title + ' » ?')) { store.removeSong(s.id); showLibrary(); }
    };
  });
  $('#b-notation').onclick = () => { store.settings().fr = !fr(); store.save(); showLibrary(); };
  $('#b-pedal').onclick = () => {
    const i = PEDALS.indexOf(pedalOpt());
    store.settings().pedal = PEDALS[(i + 1) % PEDALS.length][0];
    store.save(); showLibrary();
  };
  $('#b-export').onclick = () => store.exportFile();
  $('#b-goal').onclick = () => {
    const G4 = [50, 100, 150, 250];
    store.settings().goal = G4[(G4.indexOf(goal()) + 1) % G4.length];
    store.save(); showLibrary(); $('#settings-pop').hidden = false;
  };
  $('#b-mididiag').onclick = () => {
    const el = $('#midi-diag');
    const st = midi.stats();
    const src = (x) => { const [p, c] = String(x).split(':'); return 'entrée ' + p + ', canal ' + c; };
    const nm = (n) => T.spell(T.pc(n), { tonic: 0, mode: 'major' }, fr()) + (Math.floor(n / 12) - 1);
    const srcs = Object.entries(st.counts).sort((a, b) => b[1] - a[1]);
    el.innerHTML = !srcs.length ? 'Aucune note reçue du clavier MIDI pour l’instant. Joue quelques accords, puis touche à nouveau ce bouton.'
      : `<b>Ce que l’appli écoute :</b> ${esc(src(st.main))}.<br><b>Notes reçues :</b> ${srcs.map(([k, n]) => esc(src(k)) + ' : ' + n + (k === st.main ? ' (ton jeu)' : ' (ignoré)')).join(' · ')}<br>`
        + `<b>Derniers messages :</b> ${st.recent.map(([k, n, w]) => esc(nm(n)) + (w === 'on' ? '↓' : '↑') + (k !== st.main ? '<sup>' + esc(String(k).split(':')[1]) + '</sup>' : '')).join(' ')}`
        + (srcs.length > 1 ? '<br>Ton clavier envoie aussi des notes sur d’autres canaux : l’appli les ignore désormais.' : '<br>Tout arrive sur un seul canal.');
    el.hidden = false;
  };
  $('#b-sfx').onclick = () => { store.settings().sfx = store.settings().sfx === false; store.save(); showLibrary(); $('#settings-pop').hidden = false; };
  $('#b-sync').onclick = () => { store.settings().tab = 'progres'; store.save(); showLibrary(); };
  bindSync();
  bindSessionCard();
  bindChallenges();
  $('#b-import').onchange = async (e) => {
    try { const n = await store.importFile(e.target.files[0]); toast(n + ' morceau(x) restauré(s)'); showLibrary(); }
    catch (err) { toast(err.message); }
  };
}

/** Des grilles déjà relevées, pour découvrir l'appli et les paliers du jazz. */
function renderExamples() {
  const have = new Set(store.songs().map((s) => s.example).filter(Boolean));
  const list = EXAMPLES.filter((x) => !have.has(x.id));
  if (!list.length) return '';
  return `<div class="h2" style="margin-top:26px">Exemples à explorer</div>
    <div class="examples">${list.map((x) => `<button class="example" data-example="${x.id}">
      <b>${esc(x.title)}</b><span>${esc(x.blurb)}</span></button>`).join('')}</div>`;
}

/** Les enchaînements qui reviennent d'un morceau à l'autre. */
function renderForms() {
  const map = new Map();
  for (const song of store.songs()) {
    const key = songKey(song);
    if (!key) continue;
    for (const sec of song.sections) {
      const r = sectionRomans(sec, key);
      for (const n of [4, 3]) {
        for (let i = 0; i + n <= r.length; i++) {
          const g = r.slice(i, i + n).join(' – ');
          if (!map.has(g)) map.set(g, { n, songs: new Set(), count: 0 });
          const e = map.get(g); e.songs.add(song.title); e.count++;
        }
      }
    }
  }
  const items = [...map.entries()]
    .sort((a, b) => b[1].songs.size - a[1].songs.size || b[1].n - a[1].n || b[1].count - a[1].count)
    .filter(([, e]) => e.songs.size > 1 || e.count > 1)
    .filter(([g, e], idx, arr) => e.n === 4 || !arr.some(([g2, e2]) => e2.n === 4 && g2.includes(g) && e2.songs.size >= e.songs.size))
    .slice(0, 8);
  const howto = `<div class="howto">
    <b>Comment ça marche</b><br>
    1. Cherche une vidéo ici et lance-la. Depuis l’appli YouTube, tu peux aussi faire « Partager → Piano Lab ».<br>
    2. Joue sur ton clavier l’accord que tu entends : l’appli le nomme et te dit son rôle.<br>
    3. Appuie sur la pédale choisie (ou sur « Ajouter ») : l’accord rejoint la grille, calé sur la vidéo.<br>
    4. Au fil des morceaux, les formes qui reviennent apparaissent ici.</div>`;
  if (!items.length) return `<div class="forms"><div class="h2">Formes rencontrées</div><div class="form-songs">Les enchaînements qui reviennent, dans un morceau ou d’un morceau à l’autre, apparaîtront ici.</div>${howto}</div>`;
  return `<div class="forms"><div class="h2">Formes rencontrées</div>${items.map(([g, e]) =>
    `<div class="form-row"><span class="form-count">${e.songs.size > 1 ? e.songs.size + ' morceaux' : '×' + e.count}</span><div class="form-romans">${esc(g)}</div><div class="form-songs">${esc([...e.songs].join(' · '))}</div></div>`).join('')}${howto}</div>`;
}

// ───────────────────────────────────────────── écran morceau

function leaveSong() {
  if (state.stop) state.stop();
  state.played = [];
  if (state.player) state.player.destroy();
  clearInterval(state.tick);
  clearInterval(state.ftick);
  state.free = null;
  state.player = null;
  state.song = null;
  state.selected = null;
  state.items = null;
  setHint(null);
  state.ok = null;
}

/** Associer (ou changer) la vidéo d'un morceau. */
const videoForm = (msg, q = '') => `<div class="video-msg"><div>${msg}</div>
  <form class="attach finder" id="attach"><input type="search" enterkeyhint="search" value="${esc(q)}" placeholder="Cherche une version, ou colle un lien" autocomplete="off">
  <button class="btn primary">Chercher</button><button type="button" class="btn" data-playlist title="Les vidéos de ta playlist YouTube">📺 Ma playlist</button></form>
  <div class="results compact" id="attach-results" hidden></div></div>`;

function bindVideoForm(song) {
  const f = $('#attach');
  if (!f) return;
  bindFinder(f, $('#attach-results'), (v) => {
    if (v.id === song.videoId) { toast('C’est déjà la vidéo de ce morceau'); return; }
    const timed = allChords(song).some((c) => c.t != null);
    if (song.videoId && timed && !confirm('Changer de vidéo ?\n\nTa grille est gardée, mais les repères de temps des accords (le saut vers la vidéo) correspondaient à l’ancienne version : ils seront effacés.')) return;
    if (song.videoId) allChords(song).forEach((c) => { c.t = null; });
    song.videoId = v.id;
    if (song.title === 'Nouveau morceau' && v.title) song.title = v.title;
    store.touch(song); openSong(song.id);
  });
}

// ───────────────────────────────────────────── trouver une vidéo

/** Le morceau d'une vidéo : celui de la bibliothèque s'il existe déjà, sinon un nouveau. */
function songForVideo(id, title) {
  const had = store.songs().find((s) => s.videoId === id);
  if (had) toast('Déjà dans tes morceaux : je l’ouvre');
  return had || store.addSong({ videoId: id, title: title || null });
}

function studyVideo(id, title) {
  location.hash = '#/morceau/' + songForVideo(id, title).id;
}

const ytSearchUrl = (q) => 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q);

/** Champ unique : un lien ouvre la vidéo, des mots lancent une recherche dans l'appli. */
function bindFinder(form, box, onPick, hide = null) {
  const input = form.querySelector('input');
  let last = null;
  input.oninput = () => { if (!input.value.trim()) { box.hidden = true; box.innerHTML = ''; } };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    const id = parseVideoId(text);
    if (id) { onPick({ id, title: null }); return; }
    const pl = parsePlaylistId(text);
    if (pl) {
      store.settings().playlist = pl; store.save();
      input.value = '';
      toast('Playlist enregistrée : le bouton 📺 Ma playlist l’ouvrira');
      showPlaylist(box, onPick);
      return;
    }
    if (/^https?:\/\//i.test(text)) { toast('Ce lien YouTube n’est pas reconnu'); return; }
    input.blur(); // referme le clavier de la tablette pour voir les résultats
    box.hidden = false;
    box.innerHTML = '<div class="results-msg">Recherche…</div>';
    const ask = (last = text);
    let items = null, why = '';
    try {
      const r = await fetch('/api/search?q=' + encodeURIComponent(text));
      const d = await r.json().catch(() => ({}));
      if (r.ok) items = d.items || [];
      else why = d.error === 'quota' ? 'Le quota de recherche du jour est atteint.' : 'La recherche intégrée n’est pas disponible.';
    } catch { why = 'Pas de connexion.'; }
    if (ask !== last) return; // une autre recherche a été lancée entre-temps
    if (!items) {
      box.innerHTML = `<div class="results-msg">${why}
        <a class="btn small" href="${ytSearchUrl(text)}" target="_blank" rel="noopener">Chercher sur YouTube</a>
        <span>Puis partage la vidéo vers Piano Lab, ou colle son lien ici.</span></div>`;
      return;
    }
    if (!items.length) {
      box.innerHTML = `<div class="results-msg">Aucune vidéo trouvée pour « ${esc(text)} ».</div>`;
      return;
    }
    const shown = hide ? items.filter((v) => !hide.test(v.title)) : items;
    const gone = items.length - shown.length;
    showResults(box, shown, onPick, gone ? `Touche une vidéo · ${gone} masquée${gone > 1 ? 's' : ''} (tutos, reprises au clavier, compilations)` : undefined);
  };
  const plb = form.querySelector('[data-playlist]');
  if (plb) plb.onclick = () => { last = null; showPlaylist(box, onPick); };
}

/** Les vidéos trouvées, en vignettes ; celles déjà dans tes morceaux sont marquées. */
function showResults(box, items, onPick, head = 'Touche une vidéo pour l’étudier') {
  const mine = new Set(store.songs().map((x) => x.videoId).filter(Boolean));
  box.hidden = false;
  box.innerHTML = `<div class="results-head"><span>${head}</span>
      <button type="button" class="btn small" data-close>Fermer</button></div>
    <div class="results-grid">${items.map((v, i) => `<button type="button" class="result" data-i="${i}">
      <img src="https://i.ytimg.com/vi/${esc(v.id)}/mqdefault.jpg" alt="" loading="lazy">
      ${mine.has(v.id) ? '<em class="result-mine">✓ dans mes morceaux</em>' : ''}
      <b>${esc(v.title)}</b><span>${esc(v.channel)}</span></button>`).join('')}</div>`;
  box.querySelector('[data-close]').onclick = () => { box.hidden = true; box.innerHTML = ''; };
  box.querySelectorAll('[data-i]').forEach((el) => { el.onclick = () => onPick(items[+el.dataset.i]); });
}

const PLAYLIST_HOWTO = 'Dans YouTube : ouvre ta playlist, touche <b>Partager</b> puis <b>Copier le lien</b>, et colle-le dans le champ de recherche. Elle doit être <b>publique</b> ou <b>non répertoriée</b> (pas privée).';

/** Ta playlist YouTube, enregistrée une fois (en collant son lien), ouverte d'un bouton. */
async function showPlaylist(box, onPick) {
  const pl = store.settings().playlist;
  box.hidden = false;
  if (!pl) { box.innerHTML = `<div class="results-msg"><b>📺 Relie ta playlist</b><span>${PLAYLIST_HOWTO}</span></div>`; return; }
  box.innerHTML = '<div class="results-msg">Ta playlist arrive…</div>';
  let items = null, why = '';
  try {
    const r = await fetch('/api/playlist?list=' + encodeURIComponent(pl));
    const d = await r.json().catch(() => ({}));
    if (r.ok) items = d.items || [];
    else why = d.error === 'private' ? 'Cette playlist est privée (ou n’existe plus) : passe-la en « non répertoriée » dans YouTube, ou colle le lien d’une autre.'
      : d.error === 'quota' ? 'Le quota YouTube du jour est atteint : réessaie demain.' : 'La playlist n’est pas disponible pour l’instant.';
  } catch { why = 'Pas de connexion.'; }
  if (!items) { box.innerHTML = `<div class="results-msg">${why}<span>${PLAYLIST_HOWTO}</span></div>`; return; }
  if (!items.length) { box.innerHTML = '<div class="results-msg">Ta playlist est vide (ou ses vidéos ne sont pas lisibles ici).</div>'; return; }
  showResults(box, items, onPick, `📺 Ta playlist · ${items.length} vidéo${items.length > 1 ? 's' : ''} <button type="button" class="linkish" data-unlink>changer</button>`);
  const u = box.querySelector('[data-unlink]');
  if (u) u.onclick = () => { delete store.settings().playlist; store.save(); showPlaylist(box, onPick); };
}

/** Vidéo partagée depuis l'appli YouTube (Partager → Piano Lab) : elle arrive dans l'adresse. */
function takeShared() {
  const p = new URLSearchParams(location.search);
  const raw = [p.get('url'), p.get('text'), p.get('title')].filter(Boolean).join(' ');
  if (!raw) return;
  const id = parseVideoId(raw.match(/https?:\/\/\S+/)?.[0] || raw);
  const pl = !id && parsePlaylistId(raw.match(/https?:\/\/\S+/)?.[0] || raw);
  if (pl) { store.settings().playlist = pl; store.settings().tab = 'songs'; store.save(); history.replaceState(null, '', '/'); toast('Playlist reliée : touche 📺 Ma playlist'); return; }
  if (!id) { history.replaceState(null, '', '/'); toast('Ce partage ne contient pas de vidéo YouTube'); return; }
  const t = p.get('title');
  const song = songForVideo(id, t && !/https?:\/\//.test(t) ? t.trim() : null);
  history.replaceState(null, '', '/#/morceau/' + song.id); // route() l'ouvre juste après
}

function openSong(id) {
  leaveSong();
  const song = store.getSong(id);
  state.view = 'song';
  state.song = song;
  state.section = song.sections.length - 1;

  const nv = !song.videoId; // sans vidéo : la boussole prend la grande zone
  app.innerHTML = `<div class="song${nv ? ' novideo' : ''}">
    <div class="topbar">
      <button class="btn ghost icon-btn" id="b-back" aria-label="Retour aux morceaux">←</button>
      <button class="title" id="b-title" title="Renommer">${esc(song.title)}</button>
      <button class="btn small" id="b-video">${nv ? 'Associer une vidéo' : 'Changer de vidéo'}</button>
      <button class="btn small" id="b-an" title="Analyse du morceau">📖 Analyse</button>
      <button class="btn key-btn" id="b-key"></button>
      <span class="midi-dot"></span>${COMPASS_BTN}<button class="reload-btn" data-reload title="Recharger l’appli (dernière version)" aria-label="Recharger l’appli">⟳</button>
    </div>
    <div class="video-col">
      <div class="video-box">${nv ? '<div class="wheel-box big" id="wheel"></div>' : '<div class="video-fit"><div id="yt"></div></div>'}<div class="attach-panel" id="attach-panel" hidden></div></div>
      <div class="transport">
        <button class="btn icon-btn" data-t="back">⟲<small style="font-size:11px">5</small></button>
        <button class="btn icon-btn play" data-t="play">▶</button>
        <button class="btn icon-btn" data-t="fwd"><small style="font-size:11px">5</small>⟳</button>
        <span class="time" id="t-time">0:00</span>
        <span class="sep"></span>
        <button class="btn small" data-rate="0.5">×0,5</button>
        <button class="btn small" data-rate="0.75">×0,75</button>
        <button class="btn small on" data-rate="1">×1</button>
        <span class="sep"></span>
        <button class="btn small" data-t="a">A</button>
        <button class="btn small" data-t="b">B</button>
        <button class="btn small" data-t="loop" id="t-loop">Boucle</button>
      </div>
    </div>
    <div class="live-col">
      ${nv ? '' : '<div class="wheel-box" id="wheel"></div>'}
      <div class="live" id="live"></div>
      ${nv ? `<div class="side-help">${song.free
        ? '<b>Exploration libre.</b> Joue un accord : la carte le nomme, la boussole le place. Ajoute-le avec la pédale ou « + Ajouter ».<br><br>Passe la carte sur <b>Gamme</b> et improvise : la boussole se cale sur la gamme que tu joues.'
        : '<b>Grille d’exemple.</b> « ▶ Écouter » la joue, « 🎯 S’exercer » te fait jouer chaque accord dans l’ordre.<br><br>Les paliers <b>7e → Triton</b> la jazzifient pas à pas. Associe une vidéo en haut quand tu veux.'}</div>` : ''}
    </div>
    <div class="grid-area">
      <div class="grid-bar" id="grid-bar"></div>
      <div class="grid-rows" id="grid-rows"></div>
    </div>
    <div class="keys" id="keys"></div>
  </div>`;

  renderMidiDot($('.midi-dot'));
  $('#b-back').onclick = () => { location.hash = '#/'; };
  $('#b-title').onclick = () => {
    const t = prompt('Titre du morceau', song.title);
    if (t && t.trim()) { song.title = t.trim(); store.touch(song); $('#b-title').textContent = song.title; }
  };
  $('#b-key').onclick = openKeyMenu;
  $('#b-an').onclick = () => {
    const src = songSource(state.song);
    if (!src) { toast('Relève d’abord quelques accords : l’analyse part de ta grille'); return; }
    openAnalysis(src);
  };
  $('#b-video').onclick = () => {
    const p = $('#attach-panel');
    p.hidden = !p.hidden;
    if (p.hidden) { p.innerHTML = ''; return; }
    if (state.player && state.player.playing()) state.player.toggle();
    const q = song.free && nv ? '' : nv ? song.title + ' piano' : song.title;
    p.innerHTML = videoForm(nv ? '<b>Associer une vidéo</b><br><span>Cherche une version que tu aimes, ou colle son lien.</span>'
      : '<b>Changer de vidéo</b><br><span>Cherche une autre version du morceau, ou colle son lien. Ta grille est gardée.</span>', q)
        + '<button class="btn small ghost panel-close" aria-label="Fermer">✕</button>';
    p.querySelector('.panel-close').onclick = () => { p.hidden = true; p.innerHTML = ''; };
    bindVideoForm(song);
  };
  if (!nv) state.player = new Player($('#yt'), song.videoId, {
    onTitle: (t) => { if (song.title === 'Nouveau morceau') { song.title = t; store.touch(song); $('#b-title').textContent = t; } },
    onState: renderTransport,
    onError: (code) => {
      const why = code === 101 || code === 150 ? 'Le propriétaire de cette vidéo interdit de la lire hors de YouTube.<br><span>Cherche une autre version du morceau et colle son lien :</span>' : 'La vidéo ne peut pas être lue (code ' + code + ').';
      $('.video-fit').insertAdjacentHTML('beforeend', videoForm(why));
      bindVideoForm(song);
    },
  });
  app.querySelectorAll('[data-t]').forEach((b) => { b.onclick = () => transport(b.dataset.t); });
  app.querySelectorAll('[data-rate]').forEach((b) => {
    b.onclick = () => {
      if (!state.player) return;
      state.player.rate(+b.dataset.rate);
      app.querySelectorAll('[data-rate]').forEach((x) => x.classList.toggle('on', x === b));
    };
  });
  if (!song.videoId) $('.transport').hidden = true;
  state.tick = setInterval(renderTransport, 250);

  fitVideo();
  renderAll();
}

function renderAll() {
  if (state.view !== 'song') return;
  renderKeyBtn(); renderLive(); renderGrid(); renderWheelBox(); renderKeys();
}

function fitVideo() {
  // la boussole est carrée : sa largeur suit la hauteur disponible
  const wb = $('.live-col > .wheel-box');
  if (wb) wb.style.width = Math.min(wb.parentElement.clientHeight - 12, 520) + 'px';
  const box = $('.video-box'), fit = $('.video-fit');
  if (!box || !fit) return;
  const w = Math.min(box.clientWidth, (box.clientHeight * 16) / 9);
  fit.style.width = w + 'px';
  fit.style.height = (w * 9) / 16 + 'px';
}
window.addEventListener('resize', () => { fitVideo(); if (state.held.length) renderNow(state.held); if (state.view === 'song') renderKeys(); if (state.view === 'drill') { renderKeys(); drillWheel(); } if (state.view === 'free') renderKeys(); });

function transport(cmd) {
  const p = state.player;
  if (!p) return;
  if (cmd === 'play') p.toggle();
  if (cmd === 'back') p.seek(p.time() - 5);
  if (cmd === 'fwd') p.seek(p.time() + 5);
  if (cmd === 'a') { p.loop.a = p.time(); if (p.loop.b !== null && p.loop.b <= p.loop.a) p.loop.b = null; toast('Début de boucle : ' + fmtTime(p.loop.a)); }
  if (cmd === 'b') {
    if (p.loop.a === null || p.time() <= p.loop.a) { toast('Place d’abord le début (A)'); return; }
    p.loop.b = p.time(); p.loop.on = true; p.seek(p.loop.a);
    toast('Boucle ' + fmtTime(p.loop.a) + ' → ' + fmtTime(p.loop.b));
  }
  if (cmd === 'loop') {
    if (p.loop.a === null || p.loop.b === null) { toast('Place A puis B pendant la lecture'); return; }
    p.loop.on = !p.loop.on;
  }
  renderTransport();
}

function renderTransport() {
  const p = state.player;
  if (!p || !['song', 'drill', 'free'].includes(state.view)) return;
  const play = $('[data-t="play"]');
  if (play) play.textContent = p.playing() ? '❚❚' : '▶';
  const t = $('#t-time');
  if (t) t.textContent = fmtTime(p.time()) + ' / ' + fmtTime(p.duration());
  const l = $('#t-loop');
  if (l) {
    l.classList.toggle('on', p.loop.on);
    l.textContent = p.loop.a !== null && p.loop.b !== null ? 'Boucle ' + fmtTime(p.loop.a) + '–' + fmtTime(p.loop.b) : 'Boucle';
  }
}

function renderKeyBtn() {
  const song = state.song;
  const key = songKey(song);
  const unsure = !song.key && allChords(song).length < 4;
  $('#b-key').innerHTML = key ? `${T.keyName(key, fr())}${unsure ? ' ?' : ''}<small>${song.key ? '' : unsure ? 'à confirmer' : 'auto'}</small>` : 'Tonalité <small>à trouver</small>';
  $('#b-key').title = unsure ? 'Devinée sur trop peu d’accords : touche pour la choisir' : '';
}

function openKeyMenu() {
  const song = state.song;
  const btn = $('#b-key').getBoundingClientRect();
  const scrim = document.createElement('div');
  scrim.className = 'pop-scrim';
  const pop = document.createElement('div');
  pop.className = 'pop';
  const guess = T.guessKeys(allChords(song)).slice(0, 3);
  const keyBtn = (k) => `<button class="btn ${song.key && song.key.tonic === k.tonic && song.key.mode === k.mode ? 'on' : ''}" data-k="${k.tonic},${k.mode}">${T.keyName(k, fr())}</button>`;
  const order = [0, 7, 2, 9, 4, 11, 6, 1, 8, 3, 10, 5];
  pop.innerHTML = `
    <div class="row"><button class="btn small ${song.key ? '' : 'on'}" data-k="auto">Auto${guess[0] ? ' : ' + T.keyName(guess[0], fr()) : ''}</button>
    ${guess.slice(1).map((k) => `<span style="color:var(--text3);font-size:13px;align-self:center">ou ${T.keyName(k, fr())} ?</span>`).join('')}</div>
    <div class="h2">Majeur</div><div class="key-grid">${order.map((t) => keyBtn({ tonic: t, mode: 'major' })).join('')}</div>
    <div class="h2" style="margin-top:12px">Mineur</div><div class="key-grid">${order.map((t) => keyBtn({ tonic: T.pc(t + 9), mode: 'minor' })).join('')}</div>`;
  document.body.append(scrim, pop);
  pop.style.top = btn.bottom + 6 + 'px';
  pop.style.left = Math.max(8, Math.min(window.innerWidth - pop.offsetWidth - 8, btn.right - pop.offsetWidth)) + 'px';
  const close = () => { scrim.remove(); pop.remove(); };
  scrim.onclick = close;
  pop.querySelectorAll('[data-k]').forEach((b) => {
    b.onclick = () => {
      if (b.dataset.k === 'auto') song.key = null;
      else { const [t, m] = b.dataset.k.split(','); song.key = { tonic: +t, mode: m }; }
      store.touch(song); close(); renderAll();
    };
  });
}

/** Gamme devinée à partir des notes jouées (null s'il n'y a rien à deviner). */
function scaleGuess() {
  const g = T.guessScales(state.played);
  if (!g.length) return null;
  const best = g[0];
  const same = (a, b) => a.key.tonic === b.key.tonic && a.key.mode === b.key.mode && a.harmonic === b.harmonic;
  const alts = g.slice(1).filter((x) => x.score >= best.score - 12 && !same(x, best)).slice(0, 2);
  return { best, alts, distinct: new Set(state.played.map(T.pc)).size };
}
const wheelKey = () => (state.scaleMode && scaleGuess() ? scaleGuess().best.key : songKey(state.song));

function renderLive() {
  const el = $('#live');
  if (!el) return;
  const modes = `<div class="live-mode" role="group" aria-label="Ce que la carte cherche">
    <button class="${state.scaleMode ? '' : 'on'}" data-mode="chord">Accord</button><button class="${state.scaleMode ? 'on' : ''}" data-mode="scale">Gamme</button></div>`;
  const pedal = pedalOpt()[1].length ? '<small>ou pédale</small>' : '';
  const side = state.scaleMode
    ? `<div class="scale-actions"><button class="btn small" data-sa="use" title="Prendre cette gamme comme tonalité du morceau">Utiliser</button><button class="btn small ghost" data-sa="clear" title="Oublier les notes jouées">Effacer</button></div>`
    : `<button class="btn primary add-btn" id="b-add" title="Ajouter l’accord joué à la grille">+ Ajouter${pedal}</button>`;
  el.innerHTML = `<div class="live-body"></div><div class="live-side">${modes}${side}</div>`;
  const body = el.querySelector('.live-body');
  if (state.scaleMode) renderScaleCard(body, el);
  else { renderChordCard(body); el.querySelector('#b-add').onclick = addLive; }
  el.querySelectorAll('[data-mode]').forEach((b) => {
    b.onclick = () => {
      state.scaleMode = b.dataset.mode === 'scale';
      renderLive(); renderWheelBox(); renderKeys();
    };
  });
}

/** Comment trancher à l'oreille entre deux gammes proches : la note qui les sépare. */
function decideHint(g1, g2) {
  const nm = (g, p) => esc(T.scaleNoteNames(g, fr())[g.pcs.indexOf(p)]);
  const only1 = g1.pcs.filter((p) => !g2.pcs.includes(p));
  const only2 = g2.pcs.filter((p) => !g1.pcs.includes(p));
  const n1 = esc(T.scaleName(g1, fr())), n2 = esc(T.scaleName(g2, fr()));
  if (!only1.length) return `Mêmes notes que ${n2}. Écoute où la musique se pose : sur <b>${nm(g1, g1.pcs[0])}</b>, c’est ${n1} ; sur <b>${nm(g2, g2.pcs[0])}</b>, c’est ${n2}.`;
  if (only1.length === 1 && only2.length === 1) {
    return `Pour trancher, joue <b>${nm(g1, only1[0])}</b> (${n1}) puis <b>${nm(g2, only2[0])}</b> (${n2}) sur la musique : celle qui sonne faux élimine sa gamme.`;
  }
  return '';
}

function renderScaleCard(el, card) {
  const sg = scaleGuess();
  card.querySelector('.scale-actions').hidden = !sg;
  if (!sg) {
    el.innerHTML = `<div class="live-name placeholder">Improvise sur la musique : d’après les notes que tu joues, je cherche la gamme.</div>`;
    return;
  }
  const { best, alts, distinct } = sg;
  const names = T.scaleNoteNames(best, fr());
  const heard = new Set(state.played.map(T.pc));
  const outNames = best.out.map((p) => T.spell(p, best.key, fr()));
  el.innerHTML = `<div class="live-name scale-name">${esc(T.scaleName(best, fr()))}</div>
    <div class="scale-notes">${names.map((n, i) => `<span class="${heard.has(best.pcs[i]) ? 'hit' : ''}${i === 0 ? ' tonic' : ''}">${esc(n)}</span>`).join('')}</div>
    <div class="live-sub">${distinct < 5 ? 'À confirmer : joue encore quelques notes. ' : ''}${alts.length ? 'Ou bien : ' + alts.map((x) => esc(T.scaleName(x, fr()))).join(' · ') : ''}${outNames.length ? (alts.length || distinct < 5 ? '<br>' : '') + 'Hors gamme : ' + outNames.map(esc).join(' ') : ''}</div>
    ${alts.length ? `<div class="live-sub decide">${decideHint(best, alts[0])}</div>` : ''}`;
  card.querySelector('[data-sa="use"]').onclick = () => {
    state.song.key = { ...best.key };
    store.touch(state.song);
    toast('Tonalité du morceau : ' + T.keyName(best.key, fr()));
    renderAll();
  };
  card.querySelector('[data-sa="clear"]').onclick = () => { state.played = []; renderLive(); renderWheelBox(); renderKeys(); };
}

function renderChordCard(el) {
  const ch = state.live;
  if (!ch) {
    const s = midi.getStatus();
    el.innerHTML = `<div class="live-name placeholder">${s === 'ready'
      ? 'Joue l’accord que tu entends.'
      : 'Branche ton clavier MIDI, ou touche le cercle ou les touches en bas.'}</div>`;
    return;
  }
  const key = songKey(state.song);
  const a = key && T.analyze(ch, key);
  const names = T.toneNames(ch, key, fr());
  const notes = T.chordPcs(ch).map((p) => names.get(p)).join(' · ');
  el.innerHTML = `<div class="live-name">${esc(T.chordName(ch, key, fr()))}</div>
    ${a ? `<div class="live-roman ${fnClass(a)}">${esc(a.roman)} <span>${esc(fnLabel(a))}</span></div>` : ''}
    <div class="live-sub">${a && a.note ? esc(a.note) + ' · ' : ''}${notes}</div>
    ${a && a.rootless ? `<div class="live-sub rootless">= <b>${esc(T.chordName(a.rootless, key, fr()))}</b> sans sa fondamentale (${esc(T.spell(a.rootless.root, key, fr()))})</div>` : ''}`;
}

function renderWheelBox() {
  const el = $('#wheel');
  if (!el) return;
  const items = state.items && state.items[state.section];
  const path = items ? items.map((it) => it.ch) : state.song.sections[state.section].chords;
  const lk = wheelKey();
  const la = state.live && lk && T.analyze(state.live, lk);
  const where = !!store.settings().where;
  const wn = where ? state.whereNotes || [] : [];
  const homes = where && wn.length ? T.keysContaining(wn) : null;
  const names = [...new Set(wn.map(T.pc))].map((p) => T.spell(p, lk || { tonic: 0, mode: 'major' }, fr())).join(' ');
  const center = homes ? { name: String(homes.length), sub: homes.length > 1 ? 'tonalités' : homes.length ? 'tonalité' : 'aucune gamme' } : where ? { name: '?', sub: 'joue une note' } : null;
  el.innerHTML = renderWheel({ key: homes ? null : lk, live: where ? null : la && la.rootless ? la.rootless : state.live, path: where ? [] : path.slice(-12), fr: fr(), homes, center })
    + `<button class="where-btn ${where ? 'on' : ''}" id="where-btn" title="Dans quelles tonalités vit ce que tu joues ?">🔍 ${where ? (wn.length ? esc(names) : 'Où vit cette note ?') : 'Où vit cette note ?'}</button>`
    + (homes ? `<div class="where-info">${homes.length ? `${esc(names)} : dans ${homes.map((t) => esc(T.keyName({ tonic: t, mode: 'major' }, fr()).replace(' majeur', ''))).join(', ')} (majeur) et leurs relatives.` : 'Ces notes ne tiennent dans aucune gamme majeure.'}</div>` : '');
  $('#where-btn').onclick = () => { const st = store.settings(); st.where = !st.where; store.save(); renderWheelBox(); };
  el.querySelectorAll('.seg').forEach((seg) => {
    seg.onclick = () => {
      const ch = { root: +seg.dataset.root, quality: seg.dataset.quality };
      ch.bass = ch.root;
      setLive(ch);
      playChord(J.voice(ch));
    };
  });
}

// ───────────────────────────────────────────── grille, telle quelle ou jazzifiée

/** Les accords d'une section au palier choisi, chacun avec ses notes sous les doigts. */
function sectionItems(s) {
  const items = J.jazzify(state.song.sections[s].chords, songKey(state.song), level(), fr());
  const v = J.voiceAll(items.map((it) => it.ch));
  items.forEach((it, k) => {
    it.midis = v[k];
    const o = it.kind === 'same' && it.orig;
    if (o && Array.isArray(o.notes) && o.notes.length >= 2) { it.midis = o.notes.slice(); it.mine = true; }
  });
  return items;
}
const itemName = (it, key) => it.name || T.chordName(it.ch, key, fr());
function itemInfo(it, key) {
  const a = key && T.analyze(it.ch, key);
  if (!a) return { roman: '', cls: '' };
  if (it.kind === 'substitution') return { roman: it.roman, cls: 'fn-sec' };
  return { roman: a.roman, cls: fnClass(a) };
}
/** Moment de la vidéo : celui de l'accord relevé, ou du précédent pour un accord ajouté. */
function itemTime(items, i) {
  for (let k = i; k >= 0; k--) if (items[k].orig && items[k].orig.t != null) return items[k].orig.t;
  return null;
}
function setHint(it) {
  state.hint = it ? it.midis : [];
  state.hintNames = it ? T.toneNames(it.ch, songKey(state.song), fr(), it.rootParts) : null;
}
const selectedItem = () => state.selected && state.items && state.items[state.selected.s] && state.items[state.selected.s][state.selected.i];

const LEGEND = `<div class="legend"><span><i style="background:var(--f-t)"></i>tonique</span><span><i style="background:var(--f-sd)"></i>sous-dom.</span><span><i style="background:var(--f-d)"></i>dominante</span><span><i style="background:var(--f-sec)"></i>dom. secondaire</span><span><i style="background:var(--f-col)"></i>hors ton</span></div>`;

function renderGrid() {
  const song = state.song;
  const key = songKey(song);
  const lv = level();
  state.items = song.sections.map((_, s) => sectionItems(s));
  if (state.selected && !selectedItem()) state.selected = null;
  const sel = state.selected;
  const bar = $('#grid-bar');

  if (sel) {
    const items = state.items[sel.s];
    const it = items[sel.i];
    const t = itemTime(items, sel.i);
    const was = it.orig && it.kind !== 'same' ? `<s>${esc(T.chordName(it.orig, key, fr()))}</s> → ` : '';
    const mine = it.mine ? '<span class="bar-mine" title="Les touches exactes que tu as jouées en l’ajoutant">🖐 ta position</span>' : '';
    bar.innerHTML = `<b class="bar-name">${esc(itemName(it, key))}</b>${mine}
      <button class="btn small" data-a="hear">♪ Écouter</button>
      ${t != null && state.player ? `<button class="btn small" data-a="go">▶ Vidéo (${fmtTime(t)})</button>` : ''}
      ${lv === 0 ? `<button class="btn small" data-a="replace">↻ Remplacer par l’accord joué</button>
        <button class="btn small" data-a="left">←</button><button class="btn small" data-a="right">→</button>
        <button class="btn small" data-a="del">✕ Retirer</button><span class="why">Joue-le : les touches s’allument, et un accord juste passe au suivant.</span>`
      : `<span class="why">${was}${esc(it.why)}</span>`}
      <button class="btn small ghost" data-a="close">Fermer</button>`;
  } else {
    bar.innerHTML = `<div class="levels" role="group" aria-label="Palier">${J.LEVELS.map((L) =>
        `<button class="btn small ${L.id === lv ? 'on' : ''}" data-level="${L.id}" ${!key && L.id ? 'disabled' : ''} title="${esc(L.title)}">${L.short}</button>`).join('')}</div>
      <button class="btn small" data-a="listen">${state.stop ? '■ Arrêter' : '▶ Écouter'}</button>
      <button class="btn small" data-a="practice">🎯 S’exercer</button>
      ${lv === 0 ? `<button class="btn small" data-a="section">+ Section</button>
        <button class="btn small" data-a="rename">Renommer « ${esc(song.sections[state.section].name)} »</button>${LEGEND}`
      : `<span class="why"><b>${esc(J.LEVELS[lv].title)}.</b> ${esc(J.LEVELS[lv].intro)} Touche un accord pour savoir pourquoi.</span>`}`;
  }
  bar.querySelectorAll('[data-a]').forEach((b) => { b.onclick = () => gridAction(b.dataset.a); });
  bar.querySelectorAll('[data-level]').forEach((b) => {
    b.onclick = () => {
      if (state.stop) state.stop();
      store.settings().level = +b.dataset.level; store.save();
      state.selected = null; state.ok = null; setHint(null);
      renderGrid(); renderWheelBox(); renderKeys();
    };
  });

  const on = (p, s, i) => p && p.s === s && p.i === i;
  $('#grid-rows').innerHTML = song.sections.map((sec, s) => `
    <div class="sec-row ${s === state.section ? 'active' : ''}">
      <button class="sec-name" data-sec="${s}">${esc(sec.name)}</button>
      <div class="chips">${state.items[s].map((it, i) => {
        const info = itemInfo(it, key);
        const cls = ['chip', info.cls,
          on(sel, s, i) && 'sel', lv === 0 && on(state.fresh, s, i) && 'fresh', on(state.ok, s, i) && 'ok',
          on(state.playing, s, i) && 'playing', (it.kind === 'ajout' || it.kind === 'retour') && 'added',
          lv > 0 && it.kind === 'same' && 'kept'].filter(Boolean).join(' ');
        return `<button class="${cls}" data-s="${s}" data-i="${i}"><b>${esc(itemName(it, key))}</b><i>${info.roman ? esc(info.roman) : '&nbsp;'}</i></button>`;
      }).join('') || `<span class="chip-empty">${s === state.section ? 'Les accords ajoutés arrivent ici.' : 'vide'}</span>`}</div>
    </div>`).join('');
  state.fresh = null;

  app.querySelectorAll('[data-sec]').forEach((b) => {
    b.onclick = () => { state.section = +b.dataset.sec; state.selected = null; setHint(null); renderGrid(); renderWheelBox(); renderKeys(); };
  });
  app.querySelectorAll('.chip[data-s]').forEach((b) => {
    b.onclick = () => {
      const s = +b.dataset.s, i = +b.dataset.i;
      const same = sel && sel.s === s && sel.i === i;
      state.selected = same ? null : { s, i };
      state.section = s;
      state.ok = null;
      state.armedAt = state.plays;
      const it = state.items[s][i];
      setHint(same ? null : it);
      if (!same) {
        if (lv === 0) { const t = itemTime(state.items[s], i); if (t != null && state.player) state.player.seek(t); }
        else playChord(it.midis);
      }
      renderGrid(); renderWheelBox(); renderKeys();
      if (!same) checkTarget();
    };
  });
  const active = $('.sec-row.active');
  if (active && state.selected === null) active.scrollIntoView({ block: 'nearest' });
}

/** Écoute la section en cours (depuis l'accord choisi) : les touches suivent sur le clavier. */
function listen() {
  if (state.stop) { state.stop(); return; }
  const s = state.section;
  const items = state.items[s];
  if (!items.length) { toast('Cette section est vide'); return; }
  const from = state.selected && state.selected.s === s ? state.selected.i : 0;
  const list = items.slice(from);
  if (state.player && state.player.playing()) state.player.toggle();
  state.stop = playSequence(list.map((it) => ({ midis: it.midis, dur: it.dur * BEAT })),
    (k) => { state.playing = { s, i: from + k }; setHint(list[k]); markPlaying(); renderKeys(); },
    () => {
      state.stop = null; state.playing = null;
      setHint(selectedItem());
      if (state.view === 'song' && $('#grid-rows')) { renderGrid(); renderKeys(); }
    });
  renderGrid();
}

function markPlaying() {
  app.querySelectorAll('.chip.playing').forEach((c) => c.classList.remove('playing'));
  const p = state.playing;
  const c = p && app.querySelector(`.chip[data-s="${p.s}"][data-i="${p.i}"]`);
  if (c) { c.classList.add('playing'); c.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
}

function gridAction(a) {
  const song = state.song;
  const sel = state.selected;
  if (a === 'listen') { listen(); return; }
  if (a === 'practice') { practice(); return; }
  if (a === 'section') {
    const used = new Set(song.sections.map((s) => s.name));
    const name = SECTION_NAMES.find((n) => !used.has(n)) || 'Section ' + (song.sections.length + 1);
    song.sections.push({ name, chords: [] });
    state.section = song.sections.length - 1;
    store.touch(song); renderGrid(); renderWheelBox();
    toast('Nouvelle section : ' + name + ' (touche « Renommer » pour changer)');
    return;
  }
  if (a === 'rename') {
    const sec = song.sections[state.section];
    const n = prompt('Nom de la section (' + SECTION_NAMES.join(', ') + '…)\nLaisse vide pour supprimer une section vide.', sec.name);
    if (n === null) return;
    if (!n.trim()) {
      if (sec.chords.length) { toast('Retire d’abord ses accords'); return; }
      if (song.sections.length === 1) return;
      song.sections.splice(state.section, 1);
      state.section = Math.max(0, state.section - 1);
    } else sec.name = n.trim();
    store.touch(song); renderGrid(); renderWheelBox();
    return;
  }
  if (!sel) return;
  const it = selectedItem();
  if (a === 'close') { state.selected = null; setHint(null); state.ok = null; }
  if (a === 'hear') { playChord(it.midis); return; }
  if (a === 'go') {
    const t = itemTime(state.items[sel.s], sel.i);
    if (state.player && t != null) { state.player.seek(t); state.player.play(); }
    return;
  }
  if (level() === 0) {
    // Au palier 0, les éléments sont les accords relevés : on peut les modifier.
    const list = song.sections[sel.s].chords;
    const ch = list[sel.i];
    if (a === 'replace') {
      if (!state.live) { toast('Joue d’abord un accord'); return; }
      list[sel.i] = { ...state.live, t: ch.t, ...takeTouch() };
    }
    if (a === 'del') { list.splice(sel.i, 1); state.selected = null; setHint(null); }
    if (a === 'left' && sel.i > 0) { [list[sel.i - 1], list[sel.i]] = [list[sel.i], list[sel.i - 1]]; sel.i--; }
    if (a === 'right' && sel.i < list.length - 1) { [list[sel.i + 1], list[sel.i]] = [list[sel.i], list[sel.i + 1]]; sel.i++; }
    store.touch(song);
  }
  renderAll();
  const cur = selectedItem();
  if (cur) { setHint(cur); renderKeys(); }
}

function addLive() {
  if (state.view !== 'song') return;
  if (!state.live) { toast('Joue d’abord un accord'); return; }
  const song = state.song;
  const t = state.player && state.player.ready ? Math.round(state.player.time() * 10) / 10 : null;
  const ch = { root: state.live.root, quality: state.live.quality, bass: state.live.bass, t, ...takeTouch() };
  const sel = state.selected;
  let s = state.section, i;
  if (sel) { s = sel.s; i = sel.i + 1; song.sections[s].chords.splice(i, 0, ch); state.selected = { s, i }; }
  else { song.sections[s].chords.push(ch); i = song.sections[s].chords.length - 1; }
  state.fresh = { s, i };
  store.touch(song);
  renderAll();
}

/** Les touches exactement tenues (hauteur comprise), pour se souvenir de la position jouée. */
function takeTouch() {
  const notes = midi.heldNotes();
  return notes.length >= 2 ? { notes } : {};
}

// ───────────────────────────────────────────── clavier à l'écran

function renderKeys() {
  const el = $('#keys');
  if (!el) return;
  const held = new Set(state.held);
  const hint = new Set(state.hint || []);
  const bassHint = state.hint && state.hint[0];
  const sg = state.scaleMode && state.view === 'song' && scaleGuess();
  const fi = state.view === 'free' && state.free && state.free.kind === 'impro' ? state.free.round : null;
  const scale = new Set(sg ? sg.best.pcs : fi ? F.improPcs(fi) : []);
  const tonic = sg ? sg.best.key.tonic : fi ? fi.tonic : -1;
  const cls = (n) => (held.has(n) ? 'on' : hint.has(n) ? 'hint' + (n === bassHint ? ' lh' : '')
    : scale.has(T.pc(n)) ? 'scale' + (T.pc(n) === tonic ? ' tonic' : '') : '');
  const label = (n) => (hint.has(n) && state.hintNames ? `<span class="nm">${state.hintNames.get(T.pc(n)) || ''}</span>` : '');
  let lo = 36, hi = 95;
  state.held.forEach((n) => { if (n < lo) lo = n - (n % 12); if (n > hi) hi = n + (11 - (n % 12)); });
  const isBlack = (n) => [1, 3, 6, 8, 10].includes(n % 12);
  const whites = [];
  for (let n = lo; n <= hi; n++) if (!isBlack(n)) whites.push(n);
  const W = el.clientWidth / whites.length;
  let html = '';
  whites.forEach((n, i) => {
    html += `<div class="wk ${cls(n)}" data-n="${n}" style="left:${i * W}px;width:${W}px">${label(n)}${n % 12 === 0 ? `<span class="oct">${T.spell(0, null, fr())}${Math.floor(n / 12) - 1}</span>` : ''}</div>`;
  });
  for (let n = lo; n <= hi; n++) {
    if (!isBlack(n)) continue;
    const i = whites.indexOf(n - 1);
    html += `<div class="bk ${cls(n)}" data-n="${n}" style="left:${(i + 1) * W - W * 0.3}px;width:${W * 0.6}px">${label(n)}</div>`;
  }
  el.innerHTML = html;
  el.onclick = (e) => {
    const k = e.target.closest('[data-n]');
    if (k) midi.toggleNote(+k.dataset.n);
  };
}

// ───────────────────────────────────────────── parcours et séance du jour

const defOf = (id) => (id === 'releve' ? RELEVE : D.drillById(id) || P.stepById(id));
const isStep = (def) => !!(def && P.stepById(def.id));
const planKey = (x) => x.id + (x.inv ? P.INV : '');

/** L'exercice suivi pour les révisions ciblées : l'étape, dans un sens. */
const drillItem = (d) => (isStep(d.def) ? planKey({ id: d.def.id, inv: d.inv }) : null);
/** Ce qui accroche, à réviser en priorité (null si rien). */
const targeted = () => { const prog = store.pathProgress(); return G.targetedReview(agg().items, prog, P.currentStep(prog).id); };
/** La séance du jour : la révision ciblée (sinon au hasard), puis l'étape en cours. */
const todayPlan = () => P.sessionPlan(store.pathProgress(), Math.random, targeted());
const chalMode = (s) => (s.video ? 'video' : 'synth');
const songChip = (s, cls = 'path-song') => `<button class="${cls}" data-chal="${s.id}" data-mode="${chalMode(s)}">🎧 ${esc(s.title)}</button>`;

const TABS = [['today', 'Aujourd’hui'], ['learn', 'Parcours'], ['defis', 'Défis morceaux'], ['songs', 'Mes morceaux'], ['progres', 'Progrès']];

/** Progrès : niveau, objectif du jour, boussole de maîtrise, badges, appareils. */
function renderProgress() {
  const A = agg(), L = G.levelOf(A.xp), ctx = gameCtx(), t = A.days[D.dayOf()]?.xp || 0;
  const ms = Object.fromEntries(Object.entries(A.keys).map(([k, v]) => [k, G.mastery(v)]));
  const worked = Object.values(ms).filter(Boolean).length;
  const weak = G.weakKeys(A.keys);
  const earned = new Set(G.earnedBadges(ctx));
  const order = [...G.BADGES].sort((a, b) => earned.has(b.id) - earned.has(a.id));
  const badges = order.map((b) => {
    const got = earned.has(b.id);
    const p = !got && b.prog ? b.prog(ctx) : null;
    return `<div class="badge ${got ? 'got' : ''}"><span class="b-icon">${b.icon}</span><span class="b-txt"><b>${esc(b.title)}</b>
      <small>${esc(b.desc)}${p ? ` · ${Math.min(p[0], p[1])}/${p[1]}` : ''}</small></span></div>`;
  }).join('');
  return `<div class="progress">
    <div class="pg-col">
      <div class="pg-card level-card">
        <div class="lvl-big">${L.n}</div>
        <div class="lvl-info"><span class="h2">Niveau</span><b>${esc(L.title)}</b>
          <span class="bar"><i style="width:${L.pct}%"></i></span>
          <small>${A.xp} points · encore ${L.to - A.xp} pour le niveau ${L.n + 1}</small>${(() => { const nx = G.nextTitle(L.n); return nx ? `<small>Prochain titre : <b>${esc(nx[1])}</b> au niveau ${nx[0]}</small>` : ""; })()}</div>
        <div class="goal-ring big" title="Objectif du jour">${ring(t / goal(), 76, 8)}<span><b>${t}</b>/${goal()}</span></div>
      </div>
      <div class="pg-card pg-stats">
        <div><b>${ctx.days.length}</b><span>jours de piano</span></div>
        <div><b>${D.weekDays(store.history())}/7</b><span>jours cette semaine</span></div>
        <div><b>${A.ok}</b><span>bonnes réponses</span></div>
        <div><b>${A.combo}</b><span>meilleure série</span></div>
      </div>
      <div class="pg-card"><div class="h2">Badges · ${earned.size} sur ${G.BADGES.length}</div><div class="badges">${badges}</div></div>
      ${renderSyncCard()}
    </div>
    <div class="pg-card pg-wheel">
      <div class="h2">Ta boussole · les tonalités que tu maîtrises</div>
      <div class="wheel-box mastery">${renderWheel({ key: null, live: null, fr: fr(), mastery: ms, center: { name: String(worked), sub: 'sur 24' } })}</div>
      <div class="ms-legend">${G.MASTERY_LABELS.map((l, i) => `<span><i class="ms${i}"></i>${l}</span>`).join('')}</div>
      ${(() => { const tg = targeted(); return tg ? `<div class="pg-target"><button class="btn primary" id="b-target">🎯 Révision ciblée · ${esc(P.stepById(tg.id).title)}${tg.inv ? ' · à l’envers' : ''}</button><small>5 exercices en ${esc(tg.focus.map((k) => T.keyName(k, fr())).join(', '))}</small></div>` : ''; })()}
      <div class="pg-weak">${weak.length ? 'À renforcer : ' + weak.map((k) => `<b>${esc(T.keyName(k, fr()))}</b>`).join(', ') + '. Elles reviennent dans tes séances au fil du cercle.' : worked ? 'Rien à rattraper pour l’instant : continue d’avancer sur le cercle.' : 'Chaque exercice réussi éclaire sa tonalité. Les tonalités s’allument au fil des séances.'}</div>
    </div>
  </div>`;
}

/** Retrouver sa progression sur un autre appareil, avec un code personnel. */
function renderSyncCard() {
  const s = sync.status();
  const when = s.at ? new Date(s.at).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : null;
  if (!s.code) {
    return `<div class="pg-card sync-card"><div class="h2">☁ Tes appareils</div>
      <p>Ta progression est enregistrée sur cet appareil seulement. Avec un code personnel, tu la retrouves sur la tablette, le téléphone ou le PC. Pas de compte, pas de mot de passe.</p>
      <div class="sync-actions"><button class="btn primary" id="sy-create">Créer mon code</button>
        <form id="sy-join" class="sy-join"><input id="sy-code" placeholder="J’ai déjà un code" autocomplete="off" autocapitalize="off" spellcheck="false"><button class="btn">Relier</button></form></div>
      <div class="sy-msg" id="sy-msg"></div></div>`;
  }
  return `<div class="pg-card sync-card"><div class="h2">☁ Tes appareils · synchronisés</div>
    <p>Ton code : <b class="sy-code">${esc(s.code.toUpperCase())}</b><br>
      <small>Pour un autre appareil : « Envoyer à un autre appareil », puis ouvre le lien reçu sur cet appareil. Il est relié sans rien taper. Envoie-le seulement à toi : il donne accès à ta progression.</small></p>
    <div class="sy-msg ${s.error ? 'err' : ''}" id="sy-msg">${s.running ? 'Synchronisation…' : s.error ? esc(s.error) : when ? 'Dernière synchro : ' + when : ''}</div>
    <div class="sync-actions"><button class="btn primary" id="sy-send">📲 Envoyer à un autre appareil</button>
      <button class="btn" id="sy-now">Synchroniser maintenant</button>
      <button class="btn ghost" id="sy-forget">Ne plus synchroniser cet appareil</button></div></div>`;
}

function bindSync() {
  const msg = (t) => { const m = $('#sy-msg'); if (m) m.textContent = t; };
  const refresh = () => { if (state.view === 'library') showLibrary(); };
  if ($('#sy-create')) $('#sy-create').onclick = async () => { msg('Création du code…'); await sync.create(refresh); refresh(); };
  if ($('#sy-join')) $('#sy-join').onsubmit = async (e) => {
    e.preventDefault();
    msg('Recherche de ta progression…');
    try { await sync.join($('#sy-code').value, refresh); toast('Appareil relié : progression réunie'); refresh(); } catch (err) { msg(err.message); }
  };
  if ($('#sy-send')) $('#sy-send').onclick = async () => {
    const url = location.origin + '/#/relier/' + sync.status().code;
    if (navigator.share) {
      try { await navigator.share({ title: 'Piano Lab', text: 'Ouvre ce lien sur ton autre appareil pour y retrouver ta progression Piano Lab :', url }); } catch (e) { /* partage annulé */ }
    } else {
      try { await navigator.clipboard.writeText(url); toast('Lien copié : colle-le dans un message à toi-même'); }
      catch (e) { prompt('Copie ce lien et ouvre-le sur ton autre appareil :', url); }
    }
  };
  if ($('#sy-now')) $('#sy-now').onclick = async () => { msg('Synchronisation…'); await sync.syncNow(refresh); refresh(); };
  if ($('#sy-forget')) $('#sy-forget').onclick = () => {
    if (confirm('Cet appareil ne se synchronisera plus. Ta progression reste ici, et sur tes autres appareils. Continuer ?')) { sync.forget(); refresh(); }
  };
}

/** L'accueil : une seule chose à faire (la séance), et deux suggestions. */
function renderToday() {
  const prog = store.pathProgress();
  const cur = P.currentStep(prog);
  const doneSteps = P.STEPS.filter((s) => s.kind !== 'drills' && prog[s.id]?.validated).length;
  const total = P.STEPS.filter((s) => s.kind !== 'drills').length;
  const ch = G.nextSong(prog, store.challenges());
  const chReady = G.songReady(ch.id, prog), chStep = G.songUnlock(ch.id);
  const last = [...store.songs()].sort((a, b) => String(b.updated || '').localeCompare(String(a.updated || '')))[0];
  const dc = G.dailyChallenge(D.dayOf(), prog), dd = P.stepById(dc.id);
  const ddone = agg().days[D.dayOf()]?.daily;
  const today = D.dayOf();
  const sdone = store.history().some((x) => x.day === today && x.full);
  const fdone = freeDoneToday('ear') || freeDoneToday('impro');
  const cdone = Object.values(store.challenges()).some((c) => c && c.day === today);
  const list = [['Séance', sdone], ['Jeu libre', fdone], ['Défi du jour', ddone], ['Défi morceau', cdone]];
  const n = list.filter((x) => x[1]).length;
  return `<div class="today">
    ${renderSessionCard()}
    <div class="today-side">
      <div class="today-check ${n === list.length ? 'all' : ''}"><span class="h2">Aujourd’hui · ${n === list.length ? 'tout est fait 🎉' : `${n} sur ${list.length}`}</span>
        <div>${list.map(([t, ok]) => `<span class="tc ${ok ? 'on' : ''}">${ok ? '✓' : '○'} ${t}</span>`).join('')}</div></div>
      ${renderFreeToday()}
      <button class="today-card daily ${ddone ? 'done is-done' : ''}" id="b-daily"><span class="h2">🎲 Défi du jour · points doublés</span>
        <b>${esc(dd.title)}${dc.inv ? ' · à l’envers' : ''}</b>
        <small>${ddone ? 'Fait aujourd’hui ✓ · tu peux le refaire' : '5 exercices · un nouveau défi chaque jour'}</small></button>
      <button class="today-card" data-go="learn"><span class="h2">Parcours</span>
        <b>Étape ${cur.n} · ${esc(cur.title)}</b>
        <span class="bar"><i style="width:${Math.round((100 * doneSteps) / total)}%"></i></span>
        <small>${doneSteps} étape${doneSteps > 1 ? 's' : ''} validée${doneSteps > 1 ? 's' : ''} sur ${total}</small></button>
      <button class="today-card ${cdone ? 'is-done' : ''}" data-chal="${ch.id}" data-mode="${chalMode(ch)}"><span class="h2">Défi morceau${cdone ? ' · fait aujourd’hui' : ''}</span>
        <b>${esc(ch.title)}</b><small>${cdone ? 'Le suivant, si tu en veux un autre · ' : ''}${chReady ? `Prêt pour toi : tu as validé l’étape ${chStep.n}` : `Niveau ${ch.level} · retrouve ses accords à l’oreille`}</small></button>
      ${last ? `<button class="today-card" data-open="${last.id}"><span class="h2">Reprendre</span><b>${esc(last.title)}</b>
        <small>${allChords(last).length} accords relevés</small></button>`
        : '<button class="today-card" data-go="songs"><span class="h2">Mes morceaux</span><b>Étudier une vidéo</b><small>Cherche un morceau et relève ses accords</small></button>'}
    </div>
  </div>`;
}

function bindToday() {
  app.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => { store.settings().tab = b.dataset.go; store.save(); showLibrary(); }; });
}

const WEEK_GOAL = 4;
/** Objectif de la semaine (4 jours sur 7) plutôt qu'une série qui casse au premier oubli. */
function weekLine(h, n) {
  const w = D.weekDays(h);
  const goal = w >= WEEK_GOAL ? `Objectif de la semaine atteint : ${w} jours sur 7 ✓` : `Cette semaine : ${w} jour${w > 1 ? 's' : ''} sur ${WEEK_GOAL} visés`;
  return goal + (n > 1 ? ` · ${n} jours d’affilée` : '');
}

function renderSessionCard() {
  const h = store.history();
  const n = D.streak(h);
  const done = h.some((x) => x.day === D.dayOf() && x.full);
  const prog = store.pathProgress();
  const cur = P.currentStep(prog);
  const review = P.STEPS.some((s) => s.kind !== 'drills' && s.id !== cur.id && prog[s.id]?.validated);
  const tg = targeted();
  return `<div class="session-card ${done ? 'is-done' : ''}">
    <div class="session-top"><div class="h2">Séance du jour · une dizaine de minutes</div>
      <div class="goal-ring" title="Objectif du jour : ${goal()} points">${ring(todayXp() / goal(), 64, 7)}<span><b>${todayXp()}</b>/${goal()}</span></div></div>
    <div class="session-title">${done ? 'Faite aujourd’hui ✓' : esc(cur.n + '. ' + cur.title)}</div>
    <div class="session-sub">${(() => { const t = (prog.triades?.validated ? 'Un échauffement sur le motif des accords, ' : '') + (tg ? `une révision ciblée sur ce qui accroche (${esc(tg.focus.map((k) => T.keyName(k, fr())).join(', '))}), puis ` : review ? 'une révision rapide d’une étape validée, puis ' : '') + (cur.kind === 'drills' ? 'les trois défis.' : 'l’étape ' + cur.n + ' : ' + esc(cur.goal.charAt(0).toLowerCase() + cur.goal.slice(1))); return t.charAt(0).toUpperCase() + t.slice(1); })()}</div>
    <div class="session-days" aria-label="14 derniers jours">${D.lastDays(h).map((d) => `<i class="${d.state}" title="${d.day}"></i>`).join('')}</div>
    <div class="session-streak">${weekLine(h, n)}</div>
    <div class="session-actions"><button class="btn primary" id="b-session">${done ? 'Refaire une séance' : 'Commencer'}</button></div>
  </div>`;
}

/** Les étapes où l'on peut jouer contre la montre : un accord à trouver, vite. */
const CHRONO_KINDS = ['chord', 'degree'];

/** Sous une étape : les morceaux qu'elle rend jouables (à faire si elle est validée, à débloquer sinon). */
function pathSongs(s, e) {
  const list = G.songsForStep(s.id, store.challenges());
  if (!list.length) return '';
  const done = store.challenges();
  const open = list.filter((x) => !done[x.id]?.synth && !done[x.id]?.video);
  if (e?.validated || (s.id === 'defis' && G.songReady(list[0].id, store.pathProgress()))) {
    return open.length ? `<div class="path-songs"><span>Mets-le en pratique :</span>${open.slice(0, 3).map((x) => songChip(x)).join('')}</div>`
      : `<div class="path-songs"><span>🎧 Ses ${list.length} morceau${list.length > 1 ? 'x' : ''} sont relevé${list.length > 1 ? 's' : ''} ✓</span></div>`;
  }
  return `<div class="path-songs locked"><span>🔒 Débloque ${list.length} morceau${list.length > 1 ? 'x' : ''} : ${esc(list.slice(0, 3).map((x) => x.title).join(', '))}${list.length > 3 ? '…' : ''}</span></div>`;
}

/** Le parcours : la liste des étapes, chacune jouable seule, dans les deux sens. */
function renderPathCard() {
  const prog = store.pathProgress();
  const cur = P.currentStep(prog);
  const steps = P.STEPS.map((s) => {
    const e = prog[s.id];
    const st = e?.validated ? 'ok' : s === cur ? 'cur' : '';
    const meta = s.kind === 'drills' ? 'Résous la tension · Le tour des 12 · Degré mystère'
      : e?.validated ? 'validée' : e ? `meilleur score : ${e.best} %` : s === cur ? 'à faire maintenant' : '';
    const ei = prog[s.id + P.INV];
    const inv = P.canReverse(s)
      ? `<button class="path-inv ${ei?.validated ? 'ok' : ''}" data-inv="${s.id}" title="À l’envers : des notes sont jouées, tu dis ce que c’est">⇄ à l’envers${ei?.validated ? ' ✓' : ei ? ' · ' + ei.best + ' %' : ''}</button>` : '';
    const best = store.chronos()[s.id];
    const chrono = CHRONO_KINDS.includes(s.kind) && e ? `<button class="path-inv path-chrono" data-chrono="${s.id}" title="Le plus de réussites possible en 60 secondes">⏱ chrono${best ? ' · ' + best : ''}</button>` : '';
    return `<div class="path-row"><button class="path-step ${st}" data-step="${s.id}"><span class="ps-n">${st === 'ok' ? '✓' : s.n}</span>
      <span class="ps-t">${esc(s.title)}${meta ? `<small>${esc(meta)}</small>` : ''}</span></button>${inv}${chrono}${pathSongs(s, e)}</div>`;
  }).join('');
  return `<div class="path-card">
    <div class="h2">Le parcours</div>
    <div class="path-sub">Touche une étape pour la travailler seule. « ⇄ à l’envers » : l’appli joue, et c’est toi qui dis ce que c’est. « ⏱ chrono » : le plus d’accords justes en 60 secondes. Elle est validée quand tu réussis 8 exercices sur 10 du premier coup, sans indice.</div>
    <div class="path-steps">${steps}</div>
  </div>`;
}

function bindSessionCard() {
  if ($('#b-session')) $('#b-session').onclick = () => startDrills(todayPlan(), false);
  if ($('#b-target')) $('#b-target').onclick = () => { const tg = targeted(); if (tg) startDrills([tg], true); };
  if ($('#b-daily')) $('#b-daily').onclick = () => startDrills([G.dailyChallenge(D.dayOf(), store.pathProgress())], true);
  app.querySelectorAll('[data-chrono]').forEach((b) => { b.onclick = () => startDrills([{ id: b.dataset.chrono, chrono: 60 }], true); });
  app.querySelectorAll('[data-inv]').forEach((b) => { b.onclick = () => startDrills([{ id: b.dataset.inv, inv: true }], true); });
  app.querySelectorAll('[data-step]').forEach((b) => {
    b.onclick = () => startDrills(b.dataset.step === 'defis' ? D.DRILLS.map((x) => ({ id: x.id })) : [{ id: b.dataset.step }], true);
  });
}

function startDrills(plan, solo) {
  state.combo = 0;
  state.drill = { plan, solo, i: -1, results: {} };
  if (location.hash === '#/seance') openDrills(); else location.hash = '#/seance';
}

function openDrills() {
  const keep = state.drill;
  leaveSong();
  state.drill = keep || { plan: todayPlan(), solo: false, i: -1, results: {} };
  state.view = 'drill';
  state.scaleMode = false;
  state.live = null;
  app.innerHTML = `<div class="drill">
    <div class="topbar">
      <button class="btn ghost icon-btn" id="d-back" aria-label="Retour à la bibliothèque">←</button>
      <div class="drill-head"><b id="d-title"></b><span id="d-step"></span></div>
      <div class="drill-dots" id="d-dots"></div>
      <div class="xp-chip" id="xp-chip"></div>
      <span class="midi-dot"></span>${COMPASS_BTN}<button class="reload-btn" data-reload title="Recharger l’appli (dernière version)" aria-label="Recharger l’appli">⟳</button>
    </div>
    <div class="drill-main">
      <div class="drill-card" id="d-card"></div>
      <div class="drill-wheel"><div class="wheel-box" id="wheel"></div></div>
    </div>
    <div class="keys" id="keys"></div>
  </div>`;
  renderMidiDot($('.midi-dot'));
  renderGameBar();
  $('#d-back').onclick = () => { location.hash = '#/'; };
  nextDrill();
}

/** Allume des touches sur le clavier, avec le nom des notes de l'accord. */
function showKeys(midis, ch, key) {
  state.hint = midis || [];
  state.hintNames = ch ? T.toneNames(ch, key, fr()) : null;
}

function drillSettings() {
  const st = store.settings();
  st.drills ||= { tour: 0, steps: {} };
  return st.drills;
}

function nextDrill() {
  const d = state.drill;
  if (state.stop) state.stop();
  d.i++;
  if (d.i >= d.plan.length) { finishDrills(); return; }
  const it = d.plan[d.i];
  d.def = defOf(it.id);
  d.rounds = it.rounds || d.def.rounds;
  d.review = !!it.review;
  d.daily = !!it.daily;
  d.focus = it.focus || null;
  d.chrono = it.chrono || 0;
  d.inv = !!it.inv;
  d.song = it.song; d.mode = it.mode;
  d.round = -1; d.ok = 0; d.first = 0; d.last = null; d.ctx = null; d.lesson = false;
  if (isStep(d.def)) {
    const e = store.pathProgress()[d.def.id];
    d.ctx = P.startStep(d.def, e?.sessions || 0, Math.random, it.focus || null);
    if (d.def.id === 'cercle') d.ctx.songPaths = P.songPaths(store.songs());
    if (!e && !d.review && !d.inv && !d.daily && !d.chrono) { openLesson(); return; } // première fois : la leçon d'abord
  }
  if (d.chrono) {
    d.rounds = 999;
    d.endAt = Date.now() + d.chrono * 1000;
    clearInterval(d.tick);
    d.tick = setInterval(() => chronoTick(d), 200);
  }
  if (d.def.id === 'mystere') d.ctx = D.mysteryKey();
  if (d.def.id === 'tour') {
    const st = drillSettings();
    const prog = D.pickProgression(store.songs(), st.tour);
    d.ctx = { prog, step: st.steps[prog.id] || 0, from: prog.from ?? 0 };
  }
  nextRound();
}

/** Chrono : le temps qui reste, et à zéro on arrête l'exercice en cours. */
const chronoLeft = (d) => Math.max(0, Math.ceil((d.endAt - Date.now()) / 1000));
const chronoLabel = (d) => `⏱ ${chronoLeft(d)} s · ${d.ok} réussi${d.ok > 1 ? 's' : ''}`;
function chronoTick(d) {
  if (state.drill !== d || state.view !== 'drill' || d.summary || !d.chrono) { clearInterval(d.tick); return; }
  const el = $('#d-step');
  if (chronoLeft(d) > 0) {
    if (el) { el.textContent = chronoLabel(d); el.classList.toggle('hurry', chronoLeft(d) <= 10); }
    return;
  }
  clearInterval(d.tick);
  clearTimeout(d.autoT);
  if (el) el.classList.remove('hurry');
  d.rounds = d.round + 1; // le temps est écoulé : l'exercice en cours est le dernier
  nextRound();
}

function openLesson() {
  const d = state.drill;
  if (state.stop) state.stop();
  d.lesson = true;
  d.resume = d.round >= 0 && !!d.data; // ouverte en cours d'exercice : on y revient tel quel
  const ex = d.def.example && d.def.example();
  showKeys(null);
  if (Array.isArray(ex)) showKeys(J.voice(ex[0]), ex[0], { tonic: ex[0].root, mode: 'major' });
  renderDrill();
}

function resumeFromLesson() {
  const d = state.drill;
  if (state.stop) state.stop();
  d.lesson = false; d.resume = false;
  showKeys(null);
  renderDrill();
}

function playLessonExample() {
  const d = state.drill;
  const ex = d.def.example && d.def.example();
  if (!ex) return;
  if (state.stop) state.stop();
  const C = { tonic: 0, mode: 'major' };
  let steps, show;
  if (Array.isArray(ex)) {
    const key = d.def.id === 'mineur' ? { tonic: 9, mode: 'minor' } : C;
    const v = J.voiceAll(ex);
    steps = v.map((m) => ({ midis: m, dur: 1.3 }));
    show = (i) => showKeys(v[i], ex[i], key);
  } else if (ex.scale) {
    const base = 57 + T.pc(ex.scale.tonic - 57);
    const m = ex.scale.offs.map((o) => base + o);
    steps = m.map((n) => ({ midis: [n], dur: 0.32 }));
    show = (i) => showKeys([m[i]]);
  } else {
    const v = J.voiceAll(ex.chain);
    steps = v.map((m) => ({ midis: m, dur: 1.2 }));
    show = (i) => showKeys(v[i], ex.chain[i], C);
  }
  state.stop = playSequence(steps, (i) => { if (state.drill === d && d.lesson) { show(i); renderKeys(); } }, () => { state.stop = null; });
}

function nextRound() {
  const d = state.drill;
  clearTimeout(d.autoT);
  clearTimeout(d.longT);
  if (state.stop) state.stop();
  d.lesson = false; d.resume = false;
  d.round++;
  const def = d.def;
  if (d.round >= d.rounds) {
    const r = { ok: d.ok, of: d.rounds, first: d.first, review: d.review, daily: d.daily };
    if (d.chrono) {
      r.chrono = d.ok; r.secs = d.chrono;
      r.prev = store.chronoBest(planKey({ id: def.id, inv: d.inv }), d.ok);
      r.record = d.ok > r.prev;
      if (r.record && r.prev) celebrate('🏆', 'Nouveau record', d.ok + ' réussites en ' + d.chrono + ' secondes', 'level');
    }
    if (isStep(def) && !d.review && !d.daily && !d.chrono) {
      const pid = planKey({ id: def.id, inv: d.inv });
      const was = !!store.pathProgress()[pid]?.validated;
      r.pass = P.isPass(d.first, d.rounds);
      store.logStep(pid, d.first, d.rounds, r.pass);
      r.newly = r.pass && !was;
      if (r.newly) {
        celebrate('🪜', 'Étape validée', def.n + '. ' + def.title + (d.inv ? ' · à l’envers' : ''), 'level');
        addXp({ xp: G.XP.stepValidated, solved: false });
      }
    }
    if (def.id === 'tour') {
      const st = drillSettings();
      st.steps[d.ctx.prog.id] = d.ctx.step + d.rounds;
      st.tour++;
      store.save();
    }
    d.results[planKey({ id: def.id, inv: d.inv })] = r;
    nextDrill();
    return;
  }
  Object.assign(d, { done: false, tries: 0, hint: 0, step: 0, msg: '', wrong: [] });
  state.armedAt = state.plays;
  showKeys(null);
  const id = def.id;
  if (id === 'releve') { startChallengeRound(d); return; }
  if (isStep(def)) {
    d.data = (d.inv ? P.makeReverse : P.makeRound)(def, d.ctx, Math.random, d.last, fr());
    d.last = d.data;
    d.prevHeld = new Set(state.held);
    d.chainPrev = null;
    if (d.inv) showKeys(d.data.show);
    if (d.data.source) showKeys(d.data.source.midis);
    renderDrill();
    if (d.data.source) drillSound();
    if (def.kind === 'ear' || d.inv || (def.kind === 'scale' && d.data.sound)) drillSound();
    return;
  }
  if (id === 'tension') { d.data = D.tensionRound(); showKeys(d.data.domMidis, d.data.dom, d.data.key); }
  if (id === 'tour') d.data = D.transpose(d.ctx.prog, D.tourTonic(d.ctx.from, d.ctx.step + d.round + 1));
  if (id === 'mystere') { d.data = D.mysteryRound(d.ctx.key, Math.random, d.last); d.last = d.data; }
  renderDrill();
  if (id !== 'tour') drillSound();
}

function drillSound() {
  const d = state.drill;
  if (!d || d.lesson) { if (d && d.lesson) playLessonExample(); return; }
  if (!d.data) return;
  if (state.stop) state.stop();
  const id = d.def.id, k = d.def.kind;
  const seq = (steps) => { state.stop = playSequence(steps, null, () => { state.stop = null; }); };
  if (d.inv) {
    const lit = d.data.seq;
    state.stop = playSequence(d.data.sound, (i) => {
      if (lit && state.drill === d && !d.done && !d.hint) { showKeys(lit[i]); renderKeys(); }
    }, () => { state.stop = null; });
    return;
  }
  if (isStep(d.def)) {
    if (k === 'ear') seq(d.data.sound);
    else if (k === 'chain' || k === 'degseq') seq(d.data.midis.map((m) => ({ midis: m, dur: 1.1 })));
    else if (k === 'scale' && d.data.sound) seq(d.data.sound);
    else if (k === 'scale') seq((d.data.source && !d.done ? d.data.source.midis : d.data.midis).map((n) => ({ midis: [n], dur: d.data.source ? 0.5 : 0.35 })));
    else playChord(d.data.midis, 2);
    return;
  }
  if (id === 'tension') playChord(d.data.domMidis, 2.2);
  if (id === 'tour') seq(d.data.midis.map((m) => ({ midis: m, dur: 1.1 })));
  if (id === 'mystere') {
    const steps = d.round === 0 ? d.ctx.cadence.map((m) => ({ midis: m, dur: 0.85 })) : [{ midis: d.ctx.cadence[0], dur: 1 }];
    steps.push({ midis: [], dur: 0.45 }, { midis: d.data.midis, dur: 1.6 });
    seq(steps);
  }
}

const nmIn = (ch, key) => '<b>' + esc(T.chordName(ch, key, fr())) + '</b>';
const notesIn = (ch, key) => esc(P.chordNotes(ch, key, fr()));
/** Les notes reçues du clavier, de la plus grave à la plus aiguë : pour voir une note en trop. */
const heardIn = (notes, key) => esc([...new Set(notes.map((n) => T.spell(T.pc(n), key, fr())))].join(' · '));

/** Notes jouées pendant un exercice. */
function drillNotes(kind) {
  const d = state.drill;
  renderKeys(); drillWheel();
  if (d && d.def && d.def.id === 'releve') { if (!d.summary) challengeNotes(kind); return; }
  if (!d || !d.data || d.lesson || d.summary) return;
  // Après une réussite (avec erreur ou indice), jouer un nouvel accord passe aussi au suivant.
  if (d.done) {
    if (d.def.kind === 'scale' && !d.inv) { scaleAgain(kind); return; }
    if (d.data && d.data.circle) return; // il choisit : autre départ, ou suivant (pédale)
    if (kind === 'off') d.freed = true; else if (kind === 'on' && d.freed) nextRound();
    return;
  }
  if (d.inv) return; // à l'envers : il peut chercher au clavier, la réponse se donne avec les boutons
  const held = state.held;
  const def = d.def, id = def.id;
  clearTimeout(d.wrongT);
  const armed = state.plays > state.armedAt;

  if (isStep(def)) {
    const fresh = held.filter((n) => !d.prevHeld.has(n)).sort((a, b) => a - b);
    d.prevHeld = new Set(held);
    if (def.kind === 'scale') {
      if (kind !== 'on') return;
      for (const n of fresh) {
        const r = P.scaleNote(n, d.data, d.step);
        if (d.data.source && !d.hint) showKeys(null); // il commence : on éteint la mélodie d'origine
        if (r === 'next') { d.step++; d.msg = ''; if (d.step >= d.data.pcs.length) { drillSuccess(); return; } }
        if (r === 'wrong') {
          d.tries++;
          const len = d.data.pcs.length;
          d.msg = d.step === 0
            ? (def.id === 'basse' ? 'Pas cette note. Écoute le premier accord : sa note la plus grave. Bloqué ? L’indice joue la basse seule.' : def.id === 'relatives' ? 'Ce n’est pas la tonique de cette gamme. Relative : 3 demi-tons sous la tonique majeure, ou au-dessus de la tonique mineure. Homonyme : la même tonique.'
              : def.id === 'transposer' ? `Pas cette note : la mélodie commence sur le degré ${d.data.source.degrees[0]} de ${esc(T.keyName(d.data.key, fr()))}.`
              : `Commence par la tonique, <b>${esc(d.data.names[0])}</b>.`)
            : `<b>${esc(T.spell(n, d.data.key, fr()))}</b> n’est pas la note suivante. Tu en es à la note ${d.step + 1} sur ${len}, juste après <b>${esc(d.data.names[d.step - 1])}</b>.`;
        }
      }
      renderDrill();
      return;
    }
    if (def.kind === 'chain') {
      const target = d.data.chords[d.step];
      if (armed && J.matches(held, target)) {
        // les notes d'un accord arrivent l'une après l'autre : on juge la main une fois posée
        clearTimeout(d.chainT);
        d.chainT = setTimeout(() => chainSettled(target), 160);
        return;
      }
      if (armed && d.step > 0) {
        const j = J.matches(held, d.data.chords[d.step - 1]) ? d.step - 1 : J.matches(held, d.data.chords[0]) ? 0 : -1;
        if (j >= 0) { clearTimeout(d.chainT); d.chainT = setTimeout(() => chainRewind(j), 160); return; }
      }
    } else if (def.kind === 'degseq') {
      const target = d.data.chords[d.step];
      if (armed && J.matches(held, target)) {
        d.step++;
        state.armedAt = state.plays;
        d.msg = '';
        if (d.step >= d.data.chords.length) { drillSuccess(); return; }
        if (d.hint > 1) showKeys(d.data.midis[d.step], d.data.chords[d.step], d.data.key);
        renderDrill();
        return;
      }
    } else if (d.data.notePc !== undefined) {
      if (kind !== 'on') return;
      for (const n of fresh) {
        if (T.pc(n) === d.data.notePc) { drillSuccess(); return; }
        d.tries++;
        d.msg = `<b>${esc(T.spell(n, d.data.key, fr()))}</b> : ce n’est pas la note. Garde la tonique en tête : la note est-elle au-dessus ou en dessous ?`;
      }
      renderDrill();
      return;
    } else if (armed && P.checkChord(held, d.data)) { drillSuccess(); return; }
    if (def.kind === 'ear') return; // il cherche au clavier : on ne commente pas
  } else if (id === 'tour') {
    const target = d.data.chords[d.step];
    if (armed && J.matches(held, target)) {
      d.step++;
      state.armedAt = state.plays;
      d.msg = '';
      if (d.step >= d.data.chords.length) { drillSuccess(); return; }
      if (d.hint) showKeys(d.data.midis[d.step], d.data.chords[d.step], d.data.key);
      renderDrill();
      return;
    }
  } else {
    const res = id === 'tension' ? D.checkTension(held, d.data) : { ok: D.checkMystery(held, d.data) };
    if (res.ok) { drillSuccess(res); return; }
    if (id === 'tension' && J.matches(held, d.data.dom)) return; // il rejoue la dominante pour l'entendre
  }
  // Un accord complet mais pas le bon : on le nomme, une fois la main posée.
  if (kind !== 'off' && new Set(held.map(T.pc)).size >= 3) {
    d.wrongT = setTimeout(() => {
      const ch = T.identifyChord(midi.heldNotes());
      if (!ch || d.done || state.view !== 'drill') return;
      d.tries++;
      const k = d.data.key;
      const c = T.nameInKey(ch, k);
      const want = def.kind === 'degree' ? d.data.roman : def.kind === 'degseq' ? d.data.romans[d.step] : null;
      const an = T.analyze(c, k);
      d.msg = want
        ? (an.kind === 'diatonique'
          ? `Tu joues ${nmIn(c, k)} : c’est le <b>${esc(an.roman)}</b> de ${esc(T.keyName(k, fr()))}, pas le ${esc(want)}.`
          : `Tu joues ${nmIn(c, k)} : cet accord n’est pas dans la gamme de ${esc(T.keyName(k, fr()))}. Le ${esc(want)} est fait de notes de la gamme.`)
        : `Tu joues ${nmIn(c, k)} : pas celui-là.`;
      renderDrill();
    }, 450);
  }
}

/**
 * Gamme réussie : il peut la rejouer autant qu'il veut (comptée à chaque tour complet).
 * Pour passer : pédale, « Suivant », ou une touche gardée enfoncée une seconde.
 */
function scaleAgain(kind) {
  const d = state.drill;
  const held = state.held;
  const fresh = held.filter((n) => !d.prevHeld.has(n)).sort((a, b) => a - b);
  d.prevHeld = new Set(held);
  if (kind !== 'on' || !fresh.length) return;
  let completed = false;
  for (const n of fresh) {
    const r = P.scaleNote(n, d.data, d.rstep);
    if (r === 'next') d.rstep++;
    else if (r === 'wrong') d.rstep = T.pc(n) === d.data.pcs[0] ? 1 : 0;
    if (d.rstep >= d.data.pcs.length) {
      d.reps++;
      d.rstep = 0;
      completed = true;
      d.msg = `✓ Encore une fois juste (${d.reps + 1} fois) : ${esc(d.data.names.join(' '))}.`;
      renderDrill();
    }
  }
  // Plus d'appui long pour passer : en cherchant, il laisse souvent une note tenue. Pédale ou Suivant seulement.
}

function chainSettled(target) {
  const d = state.drill;
  if (!d || d.done || state.view !== 'drill' || d.data.chords[d.step] !== target) return;
  const held = midi.heldNotes();
  if (!J.matches(held, target)) return;
  if (d.step > 0 && d.data.dir && P.smooth(held, d.chainPrev, 4) && !P.goes(held, d.chainPrev, d.data.dir)) {
    d.tries++;
    d.msg = `C’est bien ${nmIn(target, d.data.key)}, mais tu es ${d.data.dir === 'up' ? 'redescendu' : 'remonté'}. Ce chemin ${d.data.dir === 'up' ? 'monte' : 'descend'} : cherche le renversement juste ${d.data.dir === 'up' ? 'au-dessus' : 'en dessous'}. L’indice montre une position.`;
    renderDrill();
    return;
  }
  if (d.step > 0 && !P.smooth(held, d.chainPrev, d.data.dir ? 4 : 2)) {
    d.tries++;
    d.msg = `C’est bien ${nmIn(target, d.data.key)}, mais ta main droite a sauté. Garde les notes communes avec l’accord d’avant, et déplace les autres d’un petit pas. L’indice montre une position.`;
    renderDrill();
    return;
  }
  d.chainPrev = [...held];
  d.step++;
  state.armedAt = state.plays;
  d.msg = '';
  if (d.step >= d.data.chords.length) { drillSuccess(); return; }
  if (d.hint) showKeys(d.data.midis[d.step], d.data.chords[d.step], d.data.key);
  renderDrill();
}

/** Il rejoue un accord déjà passé (le premier, ou celui d'avant) : on reprend la boucle de là, main posée. */
function chainRewind(j) {
  const d = state.drill;
  if (!d || d.done || state.view !== 'drill') return;
  const held = midi.heldNotes();
  if (!J.matches(held, d.data.chords[j])) return;
  const k = d.data.key;
  const moved = d.step !== j + 1;
  d.chainPrev = [...held];
  d.step = j + 1;
  state.armedAt = state.plays;
  d.msg = moved ? (j === 0 ? 'On reprend depuis le départ, ' : 'On reprend de ') + nmIn(d.data.chords[j], k) + ' : enchaîne avec ' + nmIn(d.data.chords[d.step], k) + '.' : '';
  if (d.hint) showKeys(d.data.midis[d.step], d.data.chords[d.step], k);
  renderDrill();
}

const REVERSE_WRONG = {
  chord: 'Non. Trouve la fondamentale (la note d’où l’accord s’empile de tierce en tierce), puis compte les demi-tons jusqu’à la note suivante : 4 = majeur, 3 = mineur.',
  scale: 'Non. La première note jouée est la tonique. Ensuite, regarde la 7e note : un demi-ton sous la tonique = harmonique.',
  degree: 'Non. Compte les notes de la gamme depuis la tonique jusqu’à la note la plus basse de l’accord en position fondamentale.',
  degseq: 'Non. Réécoute : le premier accord est-il la maison (I) ? Lesquels sont mineurs (ii, iii, vi) ?',
};

function drillAnswer(choice) {
  const d = state.drill;
  if (!d || d.done || !d.data) return;
  if (choice === d.data.answer) { drillSuccess(); return; }
  d.tries++;
  d.wrong.push(choice);
  d.msg = d.inv ? REVERSE_WRONG[d.def.kind] : d.def.id === 'melodie' ? 'Non. Garde la tonique en tête (le premier accord) : la note est-elle au-dessus ou en dessous ? Proche ou loin ?' : d.def.id === 'oreille'
    ? 'Non. Réécoute la note du milieu : haute et lumineuse = majeur, plus basse et sombre = mineur.'
    : 'Non. Réécoute et compare avec la maison, le premier accord joué.';
  renderDrill();
  drillSound();
}

/** Le tour du cercle : refaire le même genre de chemin depuis une autre case, sans compter un exercice de plus. */
function circleAgain(flip = false) {
  const d = state.drill;
  if (!d || !d.data || !d.data.circle) return;
  if (d.done) { d.ok--; if (d.lastClean) d.first--; }
  clearTimeout(d.autoT);
  d.data = flip ? P.withDir(d.data, d.data.dir === 'up' ? 'down' : 'up')
    : P.circleRound(Math.random, d.ctx.sessions, d.data.circleKind, d.data.circleKind === 'song' ? { song: d.data.song, start: d.data.start } : d.data.start, d.ctx.songPaths || [], d.data.dir || null);
  d.last = d.data;
  Object.assign(d, { done: false, tries: 0, hint: 0, step: 0, msg: '', wrong: [] });
  d.chainPrev = null;
  state.armedAt = state.plays;
  showKeys(null);
  renderDrill();
}

function drillSuccess(res = {}) {
  const d = state.drill;
  d.done = true;
  d.freed = false;
  d.auto = false;
  d.ok++;
  const clean = d.tries === 0 && !d.hint;
  if (clean) d.first++;
  gain({ clean, key: d.data.key, step: drillItem(d) });
  d.reps = 0; d.rstep = 0;
  // Réussi du premier coup : on enchaîne tout seul, le temps de voir le ✓ (et d'entendre l'accord).
  d.lastClean = clean;
  if ((clean || d.chrono) && (d.def.kind !== 'scale' || d.inv) && !d.data.circle) {
    d.auto = true;
    const round = d.round;
    clearTimeout(d.autoT);
    d.autoT = setTimeout(() => {
      if (state.drill === d && d.done && !d.summary && d.round === round) nextRound();
    }, d.chrono ? 350 : d.def.kind === 'ear' || d.inv ? 1700 : 1100);
  }
  const k = d.data.key;
  const def = d.def;
  if (d.inv) {
    const lab = d.data.choices.find((c) => c.id === d.data.answer).label;
    if (def.kind === 'scale') { d.msg = `✓ ${esc(lab)} : ${esc(d.data.names.join(' '))}.`; showKeys(d.data.midis); }
    else if (def.kind === 'degseq') d.msg = `✓ ${esc(lab)} en ${esc(T.keyName(k, fr()))} : ${d.data.chords.map((c) => nmIn(c, k)).join(' – ')}.`;
    else if (def.kind === 'degree') { d.msg = `✓ ${nmIn(d.data.target, k)}, c’est le <b>${esc(lab)}</b> de ${esc(T.keyName(k, fr()))} (${notesIn(d.data.target, k)}).`; showKeys(d.data.midis, d.data.target, k); }
    else { d.msg = `✓ ${nmIn(d.data.target, k)} : ${notesIn(d.data.target, k)}.`; showKeys(d.data.midis, d.data.target, k); }
  } else if (isStep(def)) {
    const t = d.data.target;
    if (def.kind === 'chord') d.msg = `✓ ${nmIn(t, k)} : ${notesIn(t, k)}.`;
    if (def.kind === 'degree') d.msg = `✓ Le <b>${esc(d.data.roman)}</b> de ${esc(T.keyName(k, fr()))}, c’est ${nmIn(t, k)} (${notesIn(t, k)}).`;
    if (def.kind === 'scale') d.msg = `✓ ${esc(d.data.answerName || d.data.big)} : ${esc(d.data.names.join(' '))}${d.data.why ? ' — ' + esc(d.data.why) : ''}.`;
    if (def.kind === 'chain') d.msg = d.data.circle ? `✓ ${esc(d.data.title)}, sans sauter.` : `✓ ${esc(d.data.title)} en ${esc(T.keyName(k, fr()))}, sans sauter.`;
    if (def.kind === 'degseq') d.msg = `✓ ${esc(d.data.romans.join(' – '))} en ${esc(T.keyName(k, fr()))} : ${d.data.chords.map((c) => nmIn(c, k)).join(' – ')}.${d.data.second ? '' : ' Même suite, autre tonalité ensuite.'}`;
    if (def.kind === 'ear' && d.data.notePc !== undefined) {
      d.msg = `✓ Degré <b>${d.data.degree}</b> : ${esc(d.data.name)}. Écoute-la revenir vers la tonique.`;
      showKeys([d.data.note]);
      if (state.stop) state.stop();
      state.stop = playSequence(d.data.resolve, null, () => { state.stop = null; });
    } else if (def.kind === 'ear') {
      const lab = d.data.choices.find((c) => c.id === d.data.answer).label;
      d.msg = `✓ ${esc(lab)} : ${nmIn(t, k)}.`;
      showKeys(d.data.midis, t, k);
      playChord(d.data.midis, 1.6);
    }
  } else {
    const nm = (ch) => nmIn(ch, k);
    if (def.id === 'tension') {
      d.msg = res.smooth
        ? '✓ ' + nm(d.data.target) + ', et en douceur : chaque doigt n’a bougé que d’un cran.'
        : '✓ C’est bien ' + nm(d.data.target) + '. Pour l’enchaîner, garde la main sur place : chaque note de la dominante glisse d’un demi-ton ou d’un ton.';
    }
    if (def.id === 'tour') d.msg = '✓ Suite jouée en ' + esc(T.keyName(k, fr())) + '.';
    if (def.id === 'mystere') d.msg = '✓ C’était ' + nm(d.data.target) + ', le <b>' + esc(d.data.roman) + '</b> de ' + esc(T.keyName(k, fr())) + '.';
  }
  renderDrill();
}

const QUALITY_HELP = {
  maj: 'Majeur : 4 demi-tons, puis 3.', m: 'Mineur : 3 demi-tons, puis 4.', dim: 'Diminué : 3 demi-tons, puis 3.',
  M7: 'maj7 : l’accord majeur, plus la note un demi-ton sous l’octave.', 7: '7 : l’accord majeur, plus la note un ton sous l’octave.',
  m7: 'm7 : l’accord mineur, plus la note un ton sous l’octave.',
};

function drillHint() {
  const d = state.drill;
  const k = d.data.key;
  const def = d.def;
  d.hint++;
  if (d.inv) {
    const t = d.data.target;
    if (def.kind === 'scale') { showKeys(d.data.midis); d.msg = `Les notes jouées : ${esc(d.data.names.join(' '))}.`; }
    else if (def.kind === 'degseq') { d.msg = `Les accords joués : ${d.data.chords.map((c) => nmIn(c, k)).join(' – ')}. À toi de trouver leurs degrés.`; }
    else { showKeys(d.data.midis, t, k); d.msg = def.kind === 'degree' ? `La boussole montre les accords de ${esc(T.keyName(k, fr()))}. Les noms des notes sont sur les touches.` : 'Les noms des notes sont sur les touches.'; }
  } else if (isStep(def)) {
    const t = d.data.target;
    if (def.kind === 'chord' || def.kind === 'degree') {
      if (d.hint === 1) {
        showKeys([d.data.midis[0]], t, k);
        d.msg = (def.kind === 'degree' ? `La boussole montre les accords de ${esc(T.keyName(k, fr()))}. Le ${esc(d.data.roman)} se construit sur <b>${esc(T.spell(t.root, k, fr()))}</b> (allumé). ` : 'La fondamentale est allumée. ')
          + esc(QUALITY_HELP[t.quality] || '');
      } else { showKeys(d.data.midis, t, k); d.msg = `Toutes les notes sont allumées : ${notesIn(t, k)}.`; }
    }
    if (def.kind === 'scale' && def.id !== 'basse') {
      showKeys([d.data.midis[d.step]]);
      d.msg = `Note suivante : <b>${esc(d.data.names[d.step])}</b> (allumée).`;
    }
    if (def.kind === 'chain') {
      showKeys(d.data.midis[d.step], d.data.chords[d.step], k);
      d.msg = 'Une position qui ne saute pas est allumée.';
    }
    if (def.kind === 'degseq') {
      const c = d.data.chords[d.step];
      if (d.hint === 1) d.msg = `La boussole montre les accords de ${esc(T.keyName(k, fr()))}. Le ${esc(d.data.romans[d.step])}, c’est ${nmIn(c, k)}.`;
      else { showKeys(d.data.midis[d.step], c, k); d.msg = `Les notes de ${nmIn(c, k)} sont allumées.`; }
    }
    if (def.id === 'melodie') {
      drillSound();
      if (d.hint >= 2) showKeys([60 + T.pc(k.tonic - 60)]);
      d.msg = d.hint >= 2 ? 'La tonique est allumée : joue-la, puis cherche la note en montant ou en descendant dans la gamme.'
        : 'Chante intérieurement la tonique, puis compare : 3 et 5 sonnent stables, 7 tire vers le haut, 4 veut descendre, 2 et 6 sont « en passage ».';
    } else if (def.id === 'basse') {
      if (d.hint === 1) { if (state.stop) state.stop(); state.stop = playSequence(d.data.bassOnly, null, () => { state.stop = null; }); d.msg = 'La basse seule, doublée à l’octave. Retrouve-la note par note.'; }
      else { showKeys([d.data.midis[d.step]]); d.msg = `Note suivante : <b>${esc(d.data.names[d.step])}</b> (allumée).`; }
    } else if (def.kind === 'ear') {
      drillSound();
      d.msg = def.id === 'oreille'
        ? 'Écoute la note du milieu de l’arpège : haute et lumineuse = majeur, plus basse et sombre = mineur.'
        : 'Après la maison : si ça sonne posé, c’est I. Si ça s’ouvre, IV. Si ça attend de revenir, V.' + (def.id === 'quatre' ? ' Si c’est plus mélancolique, vi.' : '');
    }
  } else {
    if (def.id === 'tension') {
      const v = J.voice(d.data.target, d.data.domMidis.slice(1));
      showKeys(v, d.data.target, k);
      d.msg = 'Vise ' + nmIn(d.data.target, k) + ' : l’accord de la tonalité, là où la tension veut se poser.';
    }
    if (def.id === 'tour') showKeys(d.data.midis[d.step], d.data.chords[d.step], k);
    if (def.id === 'mystere') {
      if (d.hint === 1) { showKeys([d.data.midis[0]], d.data.target, k); d.msg = 'La basse de l’accord est allumée.'; }
      else { showKeys(d.data.midis, d.data.target, k); d.msg = 'Toutes ses notes sont allumées : joue-le pour l’entendre.'; }
    }
  }
  renderDrill(); renderKeys();
}

function drillSkip() {
  const d = state.drill;
  const k = d.data.key;
  const def = d.def;
  if (!d.done) gain({ clean: false, solved: false, key: k, step: drillItem(d) });
  d.done = true;
  if (d.inv) {
    const lab = d.data.choices.find((c) => c.id === d.data.answer).label;
    d.msg = `La réponse : <b>${esc(lab)}</b>${d.data.chords ? ' (' + d.data.chords.map((c) => nmIn(c, k)).join(' – ') + ')' : d.data.target ? ' (' + nmIn(d.data.target, k) + ')' : ''}.`;
    if (d.data.target) showKeys(d.data.midis, d.data.target, k); else if (def.kind === 'scale') showKeys(d.data.midis);
  } else if (isStep(def)) {
    const t = d.data.target;
    if (def.kind === 'scale') {
      showKeys(d.data.midis);
      drillSound();
      d.msg = `${def.id === 'transposer' ? 'La mélodie' : 'La gamme'} : ${esc(d.data.names.join(' '))}.`;
    } else if (def.kind === 'degseq') {
      drillSound();
      d.msg = `La réponse : ${d.data.chords.map((c) => nmIn(c, k)).join(' – ')}.`;
    } else if (def.kind === 'chain') {
      drillSound();
      d.msg = 'Écoute la suite, puis passe à la suivante.';
    } else {
      showKeys(d.data.midis, t, k); playChord(d.data.midis, 2);
      if (d.data.notePc !== undefined) {
        showKeys([d.data.note]);
        if (state.stop) state.stop();
        state.stop = playSequence(d.data.resolve, null, () => { state.stop = null; });
        d.msg = `La réponse : degré <b>${d.data.degree}</b>, ${esc(d.data.name)}.`;
        renderDrill(); renderKeys();
        return;
      }
      const lab = def.kind === 'ear' ? d.data.choices.find((c) => c.id === d.data.answer).label + ' : ' : def.kind === 'degree' ? `Le ${esc(d.data.roman)}, c’est ` : '';
      d.msg = `La réponse : ${esc(lab)}${nmIn(t, k)} (${notesIn(t, k)}).`;
    }
  } else if (def.id === 'tension') {
    const v = J.voice(d.data.target, d.data.domMidis.slice(1));
    showKeys(v, d.data.target, k); playChord(v, 2);
    d.msg = 'La réponse : ' + nmIn(d.data.target, k) + '. Écoute comme la tension retombe.';
  } else if (def.id === 'mystere') {
    showKeys(d.data.midis, d.data.target, k); playChord(d.data.midis, 2);
    d.msg = 'C’était ' + nmIn(d.data.target, k) + ', le <b>' + esc(d.data.roman) + '</b>.';
  } else {
    d.msg = 'Passé. Écoute la suite, puis passe à la suivante.';
  }
  renderDrill(); renderKeys();
}

function drillPedal() {
  const d = state.drill;
  if (!d || d.summary) return;
  if (d.def && d.def.id === 'releve') { challengePedal(); return; }
  if (d.lesson && d.resume) resumeFromLesson();
  else if (d.lesson || d.done) nextRound();
  else if (d.inv || !isStep(d.def) || ['ear', 'chain', 'scale'].includes(d.def.kind) && d.def.id !== 'relatives') drillSound();
}

function renderLessonCard() {
  const d = state.drill;
  const def = d.def;
  $('#d-title').textContent = (def.n ? 'Étape ' + def.n + ' · ' : '') + def.title;
  $('#d-step').textContent = 'Leçon';
  $('#d-card').innerHTML = `<div class="d-key">Ce que tu vas apprendre</div>
    <div class="d-goal">${esc(def.goal)}</div>
    <div class="d-lesson">${def.lesson.map((p) => `<p>${p}</p>`).join('')}</div>
    <div class="d-task"><b>L’exercice :</b> ${esc(def.task)}</div>
    <div class="d-actions"><button class="btn primary" data-da="go">${d.resume ? '← Reprendre l’exercice' : 'C’est parti →'}</button>
      ${def.example ? '<button class="btn" data-da="hear">▶ Écouter l’exemple</button>' : ''}</div>
    <div class="d-foot">Pédale : ${d.resume ? 'reprendre' : 'commencer'}</div>`;
  $('#d-card').querySelectorAll('[data-da]').forEach((b) => {
    b.onclick = () => ({ go: d.resume ? resumeFromLesson : nextRound, hear: playLessonExample })[b.dataset.da]();
  });
}

function renderDrill() {
  const d = state.drill;
  if (!d || state.view !== 'drill' || d.summary) return;
  const def = d.def;
  if (def.id === 'releve') { renderChallenge(); return; }
  $('#d-dots').innerHTML = d.plan.map((x, i) => `<i class="${i < d.i ? 'done' : i === d.i ? 'cur' : ''}"></i>`).join('');
  if (d.lesson) { renderLessonCard(); renderKeys(); drillWheel(); return; }
  const k = d.data.key;
  const nm = (ch) => esc(T.chordName(ch, k, fr()));
  const kn = esc(T.keyName(k, fr()));
  const step = isStep(def);
  $('#d-title').textContent = (d.chrono ? '⏱ Chrono · ' : d.daily ? 'Défi du jour · ' : '') + (step && def.n ? `Étape ${def.n} · ${def.title}` : def.title) + (d.inv ? ' · à l’envers' : '');
  if (d.chrono) $('#d-step').textContent = chronoLabel(d);
  else $('#d-step').textContent = (d.review ? (d.focus ? `Révision ciblée (${d.focus.map((k) => T.keyName(k, fr())).join(', ')}) · ` : 'Révision · ') : d.daily ? 'Points doublés · ' : '') + (d.plan.length > 1 ? `${d.i + 1}/${d.plan.length} · ` : '') + `exercice ${d.round + 1}/${d.rounds}`;

  let body = '';
  if (d.inv) {
    const lab = d.data.choices.find((c) => c.id === d.data.answer).label;
    const head = { chord: 'Quel est cet accord ?', scale: 'Quelle est cette gamme ?', degree: `En ${kn}, quel degré est cet accord ?`, degseq: `En ${kn}, quelle suite de degrés entends-tu ?` }[def.kind];
    body = `<div class="d-key">${head}</div>
      <div class="d-big">${d.done ? esc(lab) : '?'}</div>
      <div class="d-choices">${d.data.choices.map((c) => `<button class="btn choice ${d.done && c.id === d.data.answer ? 'right' : d.wrong.includes(c.id) ? 'wrong' : ''}" data-choice="${c.id}" ${d.done || d.wrong.includes(c.id) ? 'disabled' : ''}>${esc(c.label)}</button>`).join('')}</div>`;
  } else if (step) {
    const t = d.data.target;
    if (def.kind === 'chord') {
      body = `<div class="d-key">Joue cet accord</div><div class="d-big">${esc(d.data.big)}</div>
        <div class="d-sub">${d.done ? notesIn(t, k) : ''}</div>`;
    }
    if (def.kind === 'degree') {
      body = `<div class="d-key">En ${kn}, joue l’accord</div>
        <div class="d-big"><span class="d-roman big">${esc(d.data.roman)}</span>${d.done ? ` <span class="d-arrow">= ${nm(t)}</span>` : ''}</div>
        <div class="d-sub">${d.done ? notesIn(t, k) : 'Compte les notes de la gamme depuis la tonique (I = la tonique), puis empile une note sur deux. Bloqué ? L’indice éclaire la tonalité sur la boussole.'}</div>`;
    }
    if (def.kind === 'scale') {
      const head = def.id === 'basse' ? 'Écoute, puis joue la basse' : def.id === 'transposer' ? 'Rejoue la mélodie, note par note' : def.id === 'relatives' ? 'Trouve la gamme, puis joue-la en montant' : 'Joue en montant, note par note';
      body = `<div class="d-key">${head}</div><div class="d-big">${esc(d.data.big)}${d.done && d.data.answerName && def.id === 'relatives' ? ` <span class="d-arrow">= ${esc(d.data.answerName)}</span>` : ''}</div>
        <div class="d-chips">${d.data.names.map((x, i) => `<span class="d-chip ${i < d.step ? 'ok' : i === d.step && !d.done ? 'cur' : ''}"><b>${i < d.step || d.done ? esc(x) : '?'}</b><i>${i + 1}</i></span>`).join('')}</div>
        <div class="d-sub">${esc(d.data.sub || 'De la tonique jusqu’à la tonique suivante : 8 notes.')}</div>`;
    }
    if (def.kind === 'ear') {
      const head = def.id === 'oreille' ? 'Écoute cet accord' : def.id === 'melodie' ? `En ${kn}. La tonique (1), c’est ${esc(T.spell(k.tonic, k, fr()))}` : `En ${kn}. La maison (I), c’est ${nm({ root: k.tonic, quality: 'maj', bass: k.tonic })}`;
      body = `<div class="d-key">${head}</div>
        <div class="d-big">${d.done ? (d.data.notePc !== undefined ? `${d.data.degree} <span class="d-arrow">${esc(d.data.name)}</span>` : nm(t)) : '?'}</div>
        <div class="d-choices">${d.data.choices.map((c) => `<button class="btn choice ${d.done && c.id === d.data.answer ? 'right' : d.wrong.includes(c.id) ? 'wrong' : ''}" data-choice="${c.id}" ${d.done || d.wrong.includes(c.id) ? 'disabled' : ''}>${esc(c.label)}</button>`).join('')}</div>`;
    }
    if (def.kind === 'degseq') {
      body = `<div class="d-key">En ${kn}, joue dans l’ordre${d.data.second ? ' (même suite, nouvelle tonalité)' : ''}</div>
        <div class="d-chips">${d.data.chords.map((c, i) => `<span class="d-chip deg ${i < d.step || d.done ? 'ok' : i === d.step ? 'cur' : ''}"><b>${esc(d.data.romans[i])}</b><i>${i < d.step || d.done ? nm(c) : '?'}</i></span>`).join('')}</div>
        <div class="d-sub">Majuscule = accord majeur, minuscule = mineur. Le nom de chaque accord apparaît quand tu l’as joué.</div>`;
    }
    if (def.kind === 'chain' && d.data.circle) {
      body = `<div class="d-key">${d.data.circleKind === 'song' ? 'Le chemin de ton morceau, en ' + kn : 'Suis le chemin tracé sur la boussole'}</div><div class="d-big">${esc(d.data.title)}</div>
        <div class="d-chips">${d.data.chords.map((c, i) => `<span class="d-chip ${i < d.step || d.done ? 'ok' : i === d.step ? 'cur' : ''}"><b>${nm(c)}</b><i>${d.data.circleKind === 'song' ? esc(T.analyze(c, k).roman) : i === 0 ? 'départ' : i < d.step || d.done ? '✓' : ''}</i></span>`).join('')}</div>
        <div class="d-sub">${d.data.dir ? `<b class="d-dir">${d.data.dir === 'up' ? '↗ En montant' : '↘ En descendant'}</b> : chaque accord joué un peu plus ${d.data.dir === 'up' ? 'haut' : 'bas'} que le précédent, chaque doigt bougeant d’une tierce au plus.` : 'À chaque pas, garde la note commune et glisse les autres d’un petit pas : la main ne doit pas sauter.'}</div>`;
    } else if (def.kind === 'chain') {
      body = `<div class="d-key">En ${kn}, joue dans l’ordre</div><div class="d-big">${esc(d.data.title)}</div>
        <div class="d-chips">${d.data.chords.map((c, i) => `<span class="d-chip ${i < d.step || d.done ? 'ok' : i === d.step ? 'cur' : ''}"><b>${nm(c)}</b><i>${esc(T.analyze(c, k).roman)}</i></span>`).join('')}</div>`;
    }
  } else if (def.id === 'tension') {
    const a = T.analyze(d.data.dom, k);
    body = `<div class="d-key">En ${kn}, l’accord de tension est joué</div>
      <div class="d-big">${nm(d.data.dom)} <span class="d-arrow">→ ${d.done ? nm(d.data.target) : '?'}</span></div>
      <div class="d-sub">${esc(d.data.form)}${a && a.rootless ? ' : ' + esc(T.chordName(a.rootless, k, fr())) + ' sans ' + esc(T.spell(a.rootless.root, k, fr())) : ''}. Ses touches sont allumées. Joue l’accord de ${kn} (la maison).</div>`;
  } else if (def.id === 'tour') {
    body = `<div class="d-key">${esc(d.ctx.prog.title)}</div>
      <div class="d-big">en ${kn}</div>
      <div class="d-chips">${d.data.chords.map((c, i) => `<span class="d-chip ${i < d.step || d.done ? 'ok' : i === d.step ? 'cur' : ''}"><b>${nm(c)}</b><i>${esc(T.analyze(c, k).roman)}</i></span>`).join('')}</div>
      <div class="d-sub">Joue les accords dans l’ordre. Au tour suivant, la même suite une case plus loin sur la boussole.</div>`;
  } else if (def.id === 'mystere') {
    body = `<div class="d-key">En ${kn}</div>
      <div class="d-big">${d.done ? nm(d.data.target) + ` <span class="d-roman">${esc(d.data.roman)}</span>` : '?'}</div>
      <div class="d-sub">${d.round === 0 ? 'Quatre accords posent la tonalité, puis l’accord mystère sonne. ' : 'La maison, puis l’accord mystère. '}Retrouve-le au clavier.</div>`;
  }
  const last = d.round + 1 >= d.rounds;
  const hearable = d.inv || !step || ['ear', 'chain', 'scale'].includes(def.kind) && !(def.id === 'relatives' && !d.done);
  const hearLabel = d.inv || def.kind === 'ear' || !step ? '▶ Réécouter' : '▶ Écouter';
  const actions = d.done
    ? `${d.data.circle && d.data.dir ? `<button class="btn" data-da="flip">${d.data.dir === 'up' ? '↘ Même chemin, en descendant' : '↗ Même chemin, en montant'}</button>` : ''}${d.data.circle ? `<button class="btn" data-da="again">↻ ${d.data.circleKind === 'song' ? 'Même morceau, autre accord de départ' : 'Même tour, autre départ'}</button>` : ''}<button class="btn primary" data-da="next">${last ? (d.i + 1 >= d.plan.length ? 'Voir le bilan' : 'Exercice suivant') : 'Suivant'} →</button>
       <button class="btn" data-da="hear">▶ Réécouter</button>`
    : `${hearable && def.id !== 'tension' ? `<button class="btn" data-da="hear">${def.id === 'tour' ? '▶ Écouter la suite' : hearLabel}</button>` : ''}
       ${def.id === 'tension' ? '<button class="btn" data-da="hear">▶ Réécouter</button>' : ''}
       <button class="btn" data-da="hint">💡 Indice</button>
       <button class="btn ghost" data-da="skip">Voir la réponse</button>
       ${step ? '<button class="btn ghost" data-da="lesson">📖 Leçon</button>' : ''}`;
  $('#d-card').innerHTML = `<div class="d-intro ${d.round >= 2 && !d.showTask ? 'short' : ''}" data-da="task" title="Toucher pour lire la consigne en entier"><b>Consigne :</b> ${esc(d.inv ? P.REVERSE_TASK[def.kind] : step ? def.task : def.intro)}</div>${body}
    <div class="d-msg ${d.done ? 'ok' : ''}">${d.msg || ''}</div>
    <div class="d-actions">${actions}</div>
    <div class="d-foot">${d.done ? (d.def.kind === 'scale' && !d.inv ? 'Rejoue-la autant de fois que tu veux. Pour passer : pédale ou Suivant.' : d.auto ? 'Du premier coup : on passe à la suite…' : 'Pour continuer : touche Suivant, la pédale, ou joue directement la suite.') : hearable ? 'Pédale : réécouter' : ''}</div>`;
  $('#d-card').querySelectorAll('[data-da]').forEach((b) => {
    b.onclick = () => ({ next: nextRound, again: () => circleAgain(), flip: () => circleAgain(true), hear: drillSound, hint: drillHint, skip: drillSkip, lesson: openLesson, task: () => { d.showTask = !d.showTask; renderDrill(); } })[b.dataset.da]();
  });
  $('#d-card').querySelectorAll('[data-choice]').forEach((b) => { b.onclick = () => drillAnswer(b.dataset.choice); });
  renderKeys();
  drillWheel();
}

function drillWheel() {
  renderPocket();
  const d = state.drill;
  const el = $('#wheel');
  if (!el || !d) return;
  const box = $('.drill-wheel');
  el.style.width = el.style.height = Math.max(160, Math.min(box.clientHeight, box.clientWidth, 520)) + 'px';
  if (d.lesson) {
    const key = d.def.id === 'mineur' || d.def.id === 'mineures' ? { tonic: 9, mode: 'minor' } : { tonic: d.def.id === 'majeures' ? 7 : 0, mode: 'major' };
    el.innerHTML = renderWheel({ key, live: state.live, path: [], fr: fr() });
    return;
  }
  if (!d.data) return;
  if (d.def.id === 'releve') {
    const known = d.done || d.keyFound;
    el.innerHTML = renderWheel({ key: known ? d.data.key : d.cand || null, live: state.live, path: d.data.chords.slice(0, d.done ? undefined : d.step), fr: fr() });
    if (!known) {
      el.querySelectorAll('.seg').forEach((seg) => {
        seg.onclick = () => {
          const ch = { root: +seg.dataset.root, quality: seg.dataset.quality, bass: +seg.dataset.root };
          playChord(J.voice(ch));
          d.cand = { tonic: ch.root, mode: ch.quality === 'm' ? 'minor' : 'major' };
          d.keyMiss = null;
          d.msg = '';
          renderDrill();
        };
      });
    }
    return;
  }
  const k = d.data.key;
  // Exercices d'oreille : la boussole ne doit pas donner la réponse avant qu'il l'ait trouvée.
  const ear = (d.def.kind === 'ear' || d.inv) && !d.done || d.def.kind === 'scale'; // gammes note par note : un « accord » lu sur deux notes liées ne ferait que brouiller
  // Degrés : la zone de la tonalité (avec ses chiffres romains) n'apparaît qu'en indice.
  const hideKey = (d.inv && d.def.kind !== 'degseq' && d.def.kind !== 'degree') ? !d.done : (d.def.id === 'oreille' || d.def.kind === 'degree' || d.def.kind === 'degseq') && !d.done && !d.hint;
  const la = state.live && T.analyze(state.live, k);
  const chain = !d.inv && (d.def.id === 'tour' || d.def.kind === 'chain' || d.def.kind === 'degseq');
  // Le tour du cercle : tout le chemin est tracé d'avance, c'est la carte à suivre.
  const path = chain ? (d.data.circle ? d.data.chords : d.data.chords.slice(0, d.done ? undefined : d.step)) : [];
  if (d.data.circle) {
    const cur = d.data.chords[Math.min(d.step, d.data.chords.length - 1)];
    const center = d.done ? { name: '✓', sub: 'arrivé' } : { name: T.chordName(cur, k, fr()), sub: d.step ? 'à jouer' : 'départ' };
    el.innerHTML = renderWheel({ key: d.data.circleKind === 'song' ? k : null, live: state.live, path, fr: fr(), center, target: d.done ? null : cur });
    return;
  }
  const target = !d.inv && !d.done && (d.def.id === 'tour' || d.def.kind === 'chain') ? d.data.chords[d.step] : null;
  el.innerHTML = renderWheel({ key: hideKey ? null : !d.done && d.data.wheelKey ? d.data.wheelKey : k, live: ear ? null : la && la.rootless ? la.rootless : state.live, path, fr: fr(), target });
}

function finishDrills() {
  const d = state.drill;
  d.summary = true;
  if (state.stop) state.stop();
  const full = !d.solo && d.plan.every((x) => d.results[planKey(x)]);
  store.logDrills(D.dayOf(), d.results, full);
  showKeys(null);
  const n = D.streak(store.history());
  $('#d-title').textContent = full ? 'Séance terminée' : 'Terminé';
  $('#d-step').textContent = '';
  $('#d-dots').innerHTML = d.plan.map(() => '<i class="done"></i>').join('');
  const next = P.currentStep(store.pathProgress());
  const newly = Object.values(d.results).some((r) => r.newly);
  if (d.plan.some((x) => x.daily) && d.plan.every((x) => d.results[planKey(x)])) store.award(D.dayOf(), { xp: 0, solved: false, daily: true });
  const A = agg(), L = G.levelOf(A.xp), t = A.days[D.dayOf()]?.xp || 0;
  const gb = `<div class="d-game">
      <div class="d-gain">+${d.gained || 0}<small>points</small></div>
      <div class="d-goal">${ring(t / goal(), 56, 6)}<span>${t >= goal() ? 'Objectif du jour atteint ✓' : `Objectif du jour<br><b>${t} / ${goal()}</b>`}</span></div>
      <div class="d-level"><span>Niveau ${L.n} · ${esc(L.title)}</span><span class="bar"><i style="width:${L.pct}%"></i></span><small>encore ${L.to - A.xp} points pour le niveau ${L.n + 1}</small></div>
    </div>
    ${(d.badges || []).length ? `<div class="d-badges">${d.badges.map((id) => { const b = G.BADGES.find((x) => x.id === id); return `<span class="badge-pill">${b.icon} ${esc(b.title)}</span>`; }).join('')}</div>` : ''}`;
  $('#d-card').innerHTML = `<div class="d-big">${newly ? 'Étape validée ✓' : full ? 'Bravo, c’est fait pour aujourd’hui' : 'Bien joué'}</div>
    ${gb}
    <div class="d-results">${d.plan.map((x) => {
      const r = d.results[planKey(x)], def = defOf(x.id);
      if (r.chrono !== undefined) {
        return `<div class="d-res"><b>⏱ ${esc(isStep(def) ? def.n + '. ' + def.title : def.title)}${x.inv ? ' · à l’envers' : ''}</b>
          <span>${r.chrono} réussi${r.chrono > 1 ? 's' : ''} en ${r.secs} s · ${r.record ? 'nouveau record 🏆' : 'record : ' + r.prev}</span></div>`;
      }
      const verdict = r.review ? 'révision' : r.pass === undefined ? '' : r.pass ? 'étape validée' : `il en faut ${Math.ceil(r.of * 0.8)} pour valider`;
      return `<div class="d-res"><b>${esc(isStep(def) ? def.n + '. ' + def.title : def.title)}${x.inv ? ' · à l’envers' : ''}</b>
        <span>${r.first}/${r.of} du premier coup${verdict ? ' · ' + verdict : ''}</span></div>`;
    }).join('')}</div>
    <div class="d-sub">${newly && next ? `Prochaine étape : <b>${esc(next.n + '. ' + next.title)}</b>. ` : ''}${n ? `${n} jour${n > 1 ? 's' : ''} d’affilée. ` : ''}La régularité compte plus que la durée : à demain !</div>
    ${(() => {
      const ids = Object.entries(d.results).filter(([, r]) => r.newly).map(([k]) => k.replace(P.INV, ''));
      const songs = [...new Set(ids)].flatMap((id) => G.songsForStep(id, store.challenges())).filter((x) => !store.challenges()[x.id]?.synth && !store.challenges()[x.id]?.video).slice(0, 3);
      return songs.length ? `<div class="d-songs"><b>🎧 Mets-le en pratique</b> : retrouve ces accords dans un vrai morceau.<div>${songs.map((x) => songChip(x, 'btn')).join('')}</div></div>` : '';
    })()}
    ${full ? (() => { const k = F.activityOfDay(D.dayOf()); return freeDoneToday(k) ? '' : `<div class="d-songs"><b>${FREE[k].icon} Pour finir, si tu as 5 minutes</b> : ${FREE[k].title.toLowerCase()}.<div><button class="btn" data-free="${k}">C’est parti</button></div></div>`; })() : ''}
    <div class="d-actions"><button class="btn primary" id="d-home">Retour à l’accueil</button>
      <button class="btn" id="d-again">${full ? 'Refaire une séance' : 'Recommencer'}</button></div>`;
  $('#d-home').onclick = () => { location.hash = '#/'; };
  bindFree($('#d-card'));
  $('#d-card').querySelectorAll('[data-chal]').forEach((b) => { b.onclick = () => startDrills([{ id: 'releve', song: b.dataset.chal, mode: b.dataset.mode }], true); });
  $('#d-again').onclick = () => startDrills(d.solo ? d.plan : todayPlan(), d.solo);
  renderKeys();
  const el = $('#wheel');
  if (el) el.innerHTML = '';
}

// ───────────────────────────────────────────── défis morceaux

/** « Pourquoi ça marche » : l'analyse courte du morceau, une fois la grille trouvée. */
const whyHtml = (id) => (C.ANALYSES[id] ? `<div class="d-why"><b>Pourquoi ça marche</b>${C.ANALYSES[id].map((l) => `<p>${esc(l)}</p>`).join('')}</div>` : '');

const RELEVE = { id: 'releve', kind: 'song', rounds: 1, title: 'Défi morceau', intro: '' };

function renderChallengesCard() {
  const done = store.challenges();
  const firstOpen = (C.SONGS.find((s) => !done[s.id]?.synth && !done[s.id]?.video) || C.SONGS[0]).level;
  return `<div class="chal-wrap">
  ${freeRow()}
  <div class="chal-sub">Écoute un extrait connu, trouve d’abord sa tonalité, puis ses accords, à l’oreille. <b>▶ vidéo</b> : sur le vrai morceau, le meilleur entraînement. <b>🎹</b> : l’appli le joue au synthé, si la vidéo ne passe pas.</div>
  ${C.LEVELS.map((l) => { const all = C.SONGS.filter((s) => s.level === l.n); const got = all.filter((s) => done[s.id]?.synth || done[s.id]?.video).length; return `<details class="chal-level" ${l.n === firstOpen ? 'open' : ''}><summary class="chal-lt"><b>Niveau ${l.n} · ${esc(l.title)} <em>${got}/${all.length}</em></b><span>${esc(l.sub)}</span></summary>
    ${C.SONGS.filter((s) => s.level === l.n).map((s) => {
      const d = done[s.id] || {};
      const ready = G.songReady(s.id, store.pathProgress()), u = G.songUnlock(s.id);
      return `<div class="chal-row"><span class="chal-t">${esc(s.title)} <small>${esc(s.artist)}${ready ? ' · <b class="chal-ready">prêt pour toi</b>' : ` · après l’étape ${u.n}`}</small></span>
        ${d.synth || d.video ? `<button class="btn small" data-an-chal="${s.id}" title="Analyse du morceau">📖 Analyse</button>` : '<span class="chal-none"></span>'}
        ${s.video ? `<button class="btn small ${d.video ? 'okb' : 'primary'}" data-chal="${s.id}" data-mode="video" title="Sur la vraie vidéo">▶ vidéo${d.video ? ' ✓' : ''}</button>` : '<span class="chal-none"></span>'}
        <button class="btn small ${d.synth ? 'okb' : ''}" data-chal="${s.id}" data-mode="synth" title="L’appli joue la boucle au synthé">🎹${d.synth ? ' ✓' : ''}</button></div>`;
    }).join('')}</details>`; }).join('')}</div>`;
}

function bindChallenges() {
  app.querySelectorAll('[data-an-chal]').forEach((b) => { b.onclick = () => openAnalysis(challengeSource(b.dataset.anChal)); });
  app.querySelectorAll('[data-chal]').forEach((b) => {
    b.onclick = () => startDrills([{ id: 'releve', song: b.dataset.chal, mode: b.dataset.mode }], true);
  });
}

/** Le défi suivant du même niveau, pas encore réussi dans ce mode (sinon le suivant tout court). */
function nextChallenge(id, mode) {
  const s = C.songById(id);
  const same = C.SONGS.filter((x) => x.level >= s.level && (mode !== 'video' || x.video));
  const i = same.indexOf(s);
  const after = [...same.slice(i + 1), ...same.slice(0, i)];
  return after.find((x) => !store.challenges()[x.id]?.[mode]) || after[0];
}

function startChallengeRound(d) {
  const song = C.songById(d.song);
  d.data = C.makeChallenge(song);
  d.base = d.data;
  d.offset = d.mode === 'synth' ? 0 : null;
  d.found = [];
  d.looping = false;
  d.keyFound = false;
  d.khint = 0;
  d.alt = null;
  d.cand = null;
  d.knotes = [];
  const box = $('.drill-wheel');
  box.classList.toggle('video', d.mode === 'video');
  if (d.mode === 'video') {
    const vid = (store.settings().challengeVideos || {})[song.id];
    if (vid) mountChallengeVideo(vid); else showChallengeFinder();
  } else {
    box.innerHTML = '<div class="wheel-box" id="wheel"></div>';
  }
  renderDrill();
  if (d.mode === 'synth') challengeLoop();
}

/** La partie qu'il cherche (intro, couplet…) : null tant que la maison n'est pas trouvée, ou s'il n'y en a qu'une. */
const curPart = (d) => (d.data.parts.length > 1 && d.keyFound && !d.done ? d.data.chords[Math.min(d.step, d.data.chords.length - 1)].part : null);
/** « l'accord n°3 du couplet » */
const chordRef = (d, i) => {
  const c = d.data.chords[i];
  const p = d.data.parts[c.part];
  return 'l’accord n°' + (i - p.from + 1) + (p.name ? ' (' + p.name.toLowerCase() + ')' : '');
};
const partsLine = (d, k) => d.data.parts.map((p) => (p.name ? '<br><b>' + esc(p.name) + '</b> : ' : '')
  + d.data.chords.slice(p.from, p.to).map((c) => `${nmIn(c, k)} <i class="r">${esc(C.romanOf(c, k))}</i>`).join(' – ')).join('');

let loopSeq = 0;
/** Au synthé : la boucle tourne jusqu'à ce qu'il l'arrête ou qu'il ait trouvé. */
function challengeLoop() {
  const d = state.drill;
  if (state.stop) state.stop();
  const my = ++loopSeq;
  d.looping = true;
  state.stop = playSequence(C.loopSteps(d.data, curPart(d)), null, () => {
    state.stop = null;
    setTimeout(() => {
      if (my === loopSeq && state.drill === d && d.looping && !d.done && !d.summary && state.view === 'drill') challengeLoop();
    }, 30);
  });
  renderDrill();
}
function stopLoop() {
  const d = state.drill;
  if (d) d.looping = false;
  loopSeq++;
  if (state.stop) state.stop();
}

function showChallengeFinder(again = false) {
  const d = state.drill;
  const song = C.songById(d.song);
  if (state.player) { state.player.destroy(); state.player = null; }
  const box = $('.drill-wheel');
  box.innerHTML = `<div class="chal-video">${videoForm(`<b>${again ? 'Choisis une autre version' : 'Choisis une version'} de « ${esc(song.title)} »</b><br><span>Une reprise dans une autre tonalité marche aussi : ton premier accord juste règle la tonalité.</span>`, song.title + ' ' + song.artist)}</div>`;
  bindFinder($('#attach'), $('#attach-results'), (v) => {
    const st = store.settings();
    (st.challengeVideos ||= {})[song.id] = v.id;
    store.save();
    d.offset = null; d.data = d.base; d.step = 0; d.found = []; d.msg = ''; d.keyFound = false; d.alt = null;
    mountChallengeVideo(v.id);
    renderDrill();
  });
  $('#attach').requestSubmit();
}

/** La barre sous une vidéo : reculer, lecture, vitesse, boucle A–B. */
const TOOLS_HTML = `<div class="transport chal-tools">
      <button class="btn icon-btn" data-t="back" title="Reculer de 5 secondes">⟲<small style="font-size:11px">5</small></button>
      <button class="btn icon-btn play" data-t="play">▶</button>
      <span class="time" id="t-time">0:00</span>
      <span class="sep"></span>
      <button class="btn small" data-rate="0.5" title="Ralentir (la hauteur des notes ne change pas)">×0,5</button>
      <button class="btn small" data-rate="0.75">×0,75</button>
      <button class="btn small on" data-rate="1">×1</button>
      <span class="sep"></span>
      <button class="btn small" data-t="a" title="Début de la boucle">A</button>
      <button class="btn small" data-t="b" title="Fin de la boucle : la lecture repart de A">B</button>
      <button class="btn small" data-t="loop" id="t-loop">Boucle</button>
    </div>`;
function bindTools(box) {
  box.querySelectorAll('[data-t]').forEach((b) => { b.onclick = () => transport(b.dataset.t); });
  box.querySelectorAll('[data-rate]').forEach((b) => {
    b.onclick = () => {
      if (!state.player) return;
      state.player.rate(+b.dataset.rate);
      box.querySelectorAll('[data-rate]').forEach((x) => x.classList.toggle('on', x === b));
    };
  });
  clearInterval(state.ctick);
  state.ctick = setInterval(renderTransport, 300);
}

function mountChallengeVideo(id) {
  const box = $('.drill-wheel');
  if (state.player) state.player.destroy();
  box.innerHTML = `<div class="chal-video"><div class="chal-frame"><div id="dyt"></div></div>
    ${TOOLS_HTML}</div><div class="chal-wheel"><div class="wheel-box" id="wheel"></div></div>`;
  bindTools(box);
  box.classList.toggle('show-wheel', !!(state.drill && state.drill.showWheel));
  state.player = new Player($('#dyt'), id, {
    onState: () => { const b = $('[data-da="vplay"]'); if (b) b.textContent = state.player.playing() ? '❚❚ Pause' : '▶ Lecture'; renderTransport(); },
    onError: () => { toast('Cette vidéo ne peut pas être lue ici : choisis-en une autre'); showChallengeFinder(true); },
  });
}

/** Notes jouées pendant un défi morceau. */
function challengeNotes(kind) {
  const d = state.drill;
  if (d.done || !d.data) return;
  const held = state.held;
  if (!d.keyFound) trackKeyNotes(kind);
  // Une note relâchée (une note fantôme, un doigt qui traîne en jeu lié) : on rejuge ce qui reste tenu.
  if (kind === 'off' && d.keyFound) {
    clearTimeout(d.wrongT);
    if (new Set(held.map(T.pc)).size < 3) return;
  } else if (kind === 'off') return;
  if (state.plays <= state.armedAt) return;
  if (!d.keyFound) { challengeKeyNotes(held); return; }
  const target = d.data.chords[d.step];
  const ok = C.same(held, target);
  clearTimeout(d.wrongT);
  if (ok) {
    d.found.push(d.step);
    d.step++;
    state.armedAt = state.plays;
    d.msg = '';
    showKeys(null);
    if (d.step >= d.data.chords.length) { challengeSuccess(); return; }
    if (d.hint >= 3) showKeys(J.voice(d.data.chords[d.step]), d.data.chords[d.step], d.data.key);
    const np = d.data.chords[d.step].part;
    if (np !== target.part) {
      d.hint = 0;
      d.msg = `✓ ${esc(d.data.parts[target.part].name || '')} trouvé${/^(intro|introduction)$/i.test(d.data.parts[target.part].name || '') ? 'e' : ''} ! Place à : <b>${esc(d.data.parts[np].name)}</b>.`;
      if (d.mode === 'synth' && d.looping) challengeLoop();
    }
    renderDrill();
    return;
  }
  if (new Set(held.map(T.pc)).size >= 3) {
    d.wrongT = setTimeout(() => {
      const ch = T.identifyChord(midi.heldNotes());
      if (!ch || d.done || state.view !== 'drill') return;
      d.tries++;
      const k = d.data.key;
      const c = T.nameInKey(ch, k);
      const tg = d.data.chords[d.step];
      const plain = { ...tg, bass: tg.root };
      const triad = tg.quality === '7' ? { root: tg.root, quality: 'maj', bass: tg.root } : null;
      d.msg = (tg.bass !== tg.root && C.same(midi.heldNotes(), plain))
        ? `Bon accord ! Mais écoute la basse : la note grave n’est pas celle-là. Cherche quelle note de l’accord est en bas.`
        : triad && C.same(midi.heldNotes(), triad)
        ? `Bonne base ! Mais il manque une couleur : ajoute une note pour en faire un accord de 7e.`
        : `Tu joues ${nmIn(c, k)} <small>(notes reçues : ${heardIn(midi.heldNotes(), k)})</small> : ce n’est pas ${chordRef(d, d.step)}.`
        + (T.analyze(c, k).kind === 'diatonique' ? ` (C’est le ${esc(T.analyze(c, k).roman)} de ${esc(T.keyName(k, fr()))}.)` : '');
      renderDrill();
    }, 650);
  }
}

const scaleOf = (k) => T.scaleNoteNames({ key: k, harmonic: false, pcs: T.SCALES[k.mode].map((x) => T.pc(k.tonic + x)) }, fr()).join(' ');
const keyIn = (k) => esc(T.keyName(k, fr()));

/** Les notes qu'il joue en cherchant la tonalité, pour la jauge (seulement les nouvelles). */
function trackKeyNotes(kind) {
  const d = state.drill;
  const now = state.held.slice();
  if (kind !== 'off') {
    const prev = new Set(d.prevHeld || []);
    const fresh = now.filter((n) => !prev.has(n));
    if (fresh.length) {
      (d.knotes ||= []).push(...fresh);
      const g = $('#d-gauge');
      if (g) g.innerHTML = gaugeHtml();
    }
  }
  d.prevHeld = now;
}

/** La jauge : après 6 notes, la part des 8 dernières qui sont dans la gamme. Rien avant, pour ne rien dévoiler. */
function gaugeHtml() {
  const d = state.drill;
  const notes = d.knotes || [];
  if (d.keyFound || d.done || notes.length < 6) return '';
  // Sur la vidéo, la version peut être transposée : on mesure la gamme du même type
  // (majeure ou mineure) qui colle le mieux, sans dire laquelle, pour ne rien dévoiler.
  const fit = d.mode === 'video'
    ? Math.max(...Array.from({ length: 12 }, (_, t) => C.scaleFit(notes, { tonic: t, mode: d.base.key.mode })))
    : C.scaleFit(notes, d.base.key);
  const pct = Math.round(100 * fit);
  const got = Math.round(fit * 7);
  const col = got === 7 ? 'good' : got >= 4 ? 'mid' : 'bad';
  const txt = got === 7 ? 'Les 7 notes de la gamme, d’affilée et sans fausse note. Cherche celle où la musique se pose, joue son accord et valide-le.'
    : got === 0 ? 'Ta dernière note sort de la gamme : la série repart de zéro.'
    : got + ' notes sur 7 trouvées d’affilée, sans fausse note : cherche les autres.';
  return `<div class="gauge ${col}"><span class="gauge-bar"><i style="width:${pct}%"></i></span><b>${pct} %</b><small>${txt}</small></div>`;
}

/** Première étape du défi : trouver la maison (la tonalité) avant les accords. */
function challengeKeyNotes(held) {
  const d = state.drill;
  clearTimeout(d.wrongT);
  if (new Set(held.map(T.pc)).size < 3) return;
  // Un accord tenu devient une proposition ; rien n'est validé tant qu'il ne l'a pas décidé.
  d.wrongT = setTimeout(() => {
    if (d.keyFound || d.done || state.view !== 'drill') return;
    const h = C.homeOf(midi.heldNotes());
    if (!h) return;
    d.cand = h;
    d.msg = `Tu joues ${keyIn(h)}. Si c’est la maison, valide-le ; sinon, continue de chercher.`;
    renderDrill();
  }, 450);
}

/** Il décide : cet accord est la maison. Le verdict n'arrive qu'ici. */
function challengeKeyValidate() {
  const d = state.drill;
  const h = d.cand;
  if (!h || d.keyFound) return;
  const v = C.judgeHome(h, d.base.key);
  if (v.kind === 'ok') { challengeKeyFound(0, v.rel); return; }
  // Sur la vidéo, la version peut être transposée : ce qu'il a validé fait foi, les accords confirmeront.
  if (d.mode === 'video') { challengeKeyFound(v.offset, h.mode !== d.base.key.mode, false, true); return; }
  d.tries++;
  d.cand = null;
  d.keyMiss = h;
  d.msg = v.kind === 'color' ? 'Bonne note, mauvaise couleur : essaie l’autre (majeur ↔ mineur).' : '';
  renderDrill();
}

function challengeKeyFound(offset, rel = false, given = false, moved = false) {
  const d = state.drill;
  clearTimeout(d.wrongT);
  d.offset = offset;
  d.data = offset ? C.transposeChallenge(d.base, offset) : d.base;
  d.keyFound = true;
  d.relHeard = rel;
  d.alt = null;
  d.cand = null;
  d.keyMiss = null;
  d.step = 0;
  d.found = [];
  state.armedAt = state.plays;
  showKeys(null);
  const k = d.data.key;
  d.msg = (moved ? `✓ Ta version est en <b>${keyIn(rel ? C.relativeOf(k) : k)}</b>${rel ? ` (la grille se lit en ${keyIn(k)}, son relatif)` : ''}. L’originale est en ${keyIn(d.base.key)} : tout le défi est transposé, seuls les degrés comptent. Si les accords ne collent pas, touche « ↺ Tonalité ».`
    : given ? `La maison : <b>${keyIn(k)}</b>.`
    : rel ? `✓ Tu as joué ${keyIn(C.relativeOf(k))}, son relatif : c’est la même gamme. La grille se lit en <b>${keyIn(k)}</b>.`
    : `✓ Trouvé : la maison est <b>${keyIn(k)}</b>.`)
    + ` Sa gamme : ${esc(scaleOf(k))}. Maintenant, les accords : presque tous sont faits de ces notes.`;
  renderDrill(); renderKeys();
}

/** Les débuts de parties notés sur la vidéo choisie (null hors vidéo ou sans parties). */
function chalMarks(d, create = false) {
  if (d.mode !== 'video' || !state.player || d.data.parts.length < 2) return null;
  const vid = (store.settings().challengeVideos || {})[d.song];
  if (!vid) return null;
  const st = store.settings();
  const all = (st.challengeMarks ||= {});
  const id = d.song + ':' + vid;
  if (create) all[id] ||= {};
  return all[id] || {};
}

/** Les 7 accords de la gamme, dans l'ordre des degrés. */
function scaleChords(k) {
  const sc = T.SCALES[k.mode];
  return sc.map((x, i) => {
    const r = T.pc(k.tonic + x);
    const third = T.pc(sc[(i + 2) % 7] - x), fifth = T.pc(sc[(i + 4) % 7] - x);
    return { root: r, quality: third === 4 ? 'maj' : fifth === 6 ? 'dim' : 'm', bass: r };
  });
}

/** La frise : les 7 degrés de la tonalité, l'accord joué allumé, ceux du morceau déjà trouvés soulignés. */
function renderStrip() {
  const el = $('#d-strip');
  const d = state.drill;
  if (!el || !d || !d.data) return;
  if (store.settings().strip === false) { el.innerHTML = ''; return; }
  const k = d.data.key;
  const got = new Set(d.data.chords.filter((c, i) => i < d.step || d.done).map((c) => c.root));
  const lv = state.live;
  el.className = 'd-strip';
  el.innerHTML = scaleChords(k).map((c, i) => {
    const on = lv && lv.root === c.root;
    return `<button class="deg-cell ${on ? 'on' : ''} ${got.has(c.root) ? 'got' : ''}" data-sc="${i}"><i>${esc(T.analyze(c, k).roman)}</i><b>${esc(T.chordName(c, k, fr()))}</b></button>`;
  }).join('');
  const list = scaleChords(k);
  el.querySelectorAll('[data-sc]').forEach((b) => { b.onclick = () => playChord(J.voice(list[+b.dataset.sc])); });
}

/** Changer d'écoute en cours de défi : vidéo ↔ synthé, sans perdre ce qui est trouvé. */
function setChallengeMode(m) {
  const d = state.drill;
  stopLoop();
  if (state.player) { state.player.destroy(); state.player = null; }
  d.mode = m;
  const box = $('.drill-wheel');
  box.classList.toggle('video', m === 'video');
  if (m === 'video') {
    const vid = (store.settings().challengeVideos || {})[d.song];
    if (vid) mountChallengeVideo(vid); else showChallengeFinder();
    renderDrill();
  } else {
    box.innerHTML = '<div class="wheel-box" id="wheel"></div>';
    challengeLoop();
  }
}

function challengeKeyReset() {
  const d = state.drill;
  Object.assign(d, { keyFound: false, cand: null, keyMiss: null, knotes: [], offset: null, data: d.base, step: 0, found: [], alt: null, msg: 'Retrouve la maison de ta version : joue l’accord où la musique se pose, puis valide-le.' });
  showKeys(null);
  renderDrill(); renderKeys();
}

function challengeSuccess() {
  const d = state.drill;
  d.done = true;
  d.ok++;
  const clean = d.tries === 0 && d.hint < 2 && d.khint < 2;
  if (clean) d.first++;
  gain({ clean, key: d.data.key, xp: clean ? G.XP.songClean : G.XP.songSolved });
  stopLoop();
  const all = store.challenges();
  (all[d.song] ||= {})[d.mode] = true;
  all[d.song].day = D.dayOf();
  store.save();
  store.logDrills(D.dayOf(), { ['releve:' + d.song]: { ok: 1, of: 1, first: d.tries === 0 ? 1 : 0 } }, false);
  const k = d.data.key;
  const rk = C.relativeOf(k);
  const other = d.relHeard ? `<br>Tu as entendu la maison en ${keyIn(rk)} : lu depuis là, c’est ${d.data.chords.map((c) => esc(C.romanOf(c, rk))).join(' – ')}. Les deux lectures sont justes ; on numérote d’habitude depuis le majeur, ce qui montre la parenté avec les autres morceaux.` : '';
  d.msg = `✓ Trouvé ! En ${esc(T.keyName(k, fr()))} : ${partsLine(d, k)}.` + other + whyHtml(d.song);
  renderDrill();
}

function challengeHint() {
  const d = state.drill;
  if (!d.keyFound) {
    d.khint++;
    const k = d.base.key;
    if (d.khint === 1) d.msg = 'Écoute la fin de la boucle : la musique s’y pose, comme un point final. Cherche d’abord la note grave de ce moment, puis son accord.';
    else if (d.khint === 2) d.msg = `La note de la maison${d.mode === 'video' ? ' (version d’origine)' : ''} : <b>${esc(T.spell(k.tonic, k, fr()))}</b>. Majeur ou mineur ? Joue les deux, écoute lequel colle.`;
    else { challengeKeyFound(0, false, true); return; }
    renderDrill();
    return;
  }
  d.hint++;
  const k = d.data.key;
  const c = d.data.chords[d.step];
  const ref = chordRef(d, d.step);
  const Ref = ref[0].toUpperCase() + ref.slice(1);
  const inv = c.bass !== c.root ? ` Attention, il est renversé : <b>${esc(T.spell(c.bass, k, fr()))}</b> à la basse.` : '';
  if (d.hint === 1) d.msg = `${Ref} est le <b>${esc(C.romanOf(c, k))}</b> de ${esc(T.keyName(k, fr()))}.${inv}`;
  else if (d.hint === 2) d.msg = `${Ref}, c’est ${nmIn(c, k)}.${inv}`;
  else { showKeys(J.voice(c), c, k); d.msg = `Ses touches sont allumées : ${notesIn(c, k)}.`; }
  renderDrill(); renderKeys();
}

function challengeSkip() {
  const d = state.drill;
  if (!d.done) gain({ clean: false, solved: false, key: d.data.key });
  d.done = true;
  d.keyFound = true;
  if (d.offset === null) d.offset = 0;
  stopLoop();
  const k = d.data.key;
  d.msg = `La grille : ${partsLine(d, k)}.` + whyHtml(d.song);
  renderDrill();
}

function challengeToSong() {
  const d = state.drill;
  const song = C.songById(d.song);
  const vid = d.mode === 'video' ? (store.settings().challengeVideos || {})[song.id] : null;
  const s = store.addSong({ title: song.title + ' — ' + song.artist, videoId: vid, key: d.data.key, sections: d.data.parts.map((p) => ({ name: p.name || 'Extrait', chords: d.data.bars.slice(p.barFrom, p.barTo) })) });
  location.hash = '#/morceau/' + s.id;
}

function renderChallenge() {
  const d = state.drill;
  const song = C.songById(d.song);
  const lv = C.LEVELS[song.level - 1];
  const k = d.data.key;
  const showKey = d.done || d.keyFound;
  $('#d-title').textContent = 'Défi · ' + song.title;
  $('#d-step').textContent = `Niveau ${song.level} · ${d.mode === 'synth' ? 'au synthé' : 'sur la vidéo'}`;
  $('#d-dots').innerHTML = '';
  // vert : la tonalité attendue (ou sa relative) ; orange : une version transposée ; rouge : pas la maison
  const moved = showKey && d.mode === 'video' && d.offset;
  const kcls = showKey ? (moved ? 'moved' : 'ok') : d.keyMiss ? 'bad' : 'cur';
  const keyChip = `<span class="d-chip key ${kcls}"><b>${showKey ? keyIn(k) : d.keyMiss ? '✗ ' + keyIn(d.keyMiss) : d.cand ? keyIn(d.cand) + ' ?' : '?'}</b><i>${moved ? '↕ transposée · originale ' + keyIn(d.base.key) : '🏠 tonalité'}</i></span>`;
  const chip = (c, i, p) => {
    const got = i < d.step || d.done;
    return `<span class="d-chip ${got ? 'ok' : d.keyFound && i === d.step ? 'cur' : ''}"><b>${got ? esc(T.chordName(c, k, fr())) : '?'}</b><i>${got && showKey ? esc(C.romanOf(c, k)) : i - p.from + 1}</i></span>`;
  };
  const multi = d.data.parts.length > 1;
  const cp = curPart(d);
  const marks = chalMarks(d);
  const markTools = (pi) => {
    if (!marks) return '';
    const t = marks[pi];
    const next = Object.keys(marks).map(Number).filter((x) => x > pi).sort((a, b) => a - b)[0];
    return `<button class="pm" data-pm="${pi}" title="Cette partie commence ici (moment actuel de la vidéo)">📍${t === undefined ? ' Marquer le début' : ''}</button>`
      + (t !== undefined ? `<button class="pm" data-pg="${pi}" title="Aller au début de la partie">▶ ${fmtTime(t)}</button>` : '')
      + (t !== undefined && next !== undefined ? `<button class="pm" data-pl="${pi}" data-pe="${next}" title="Répéter cette partie en boucle">⟳ en boucle</button>` : '');
  };
  const chips = multi
    ? `<div class="d-chips">${keyChip}</div>` + d.data.parts.map((p, pi) => `<div class="d-part ${pi === cp ? 'cur' : ''}"><div class="d-part-head"><span class="d-part-name">${esc(p.name)}</span>${markTools(pi)}</div><div class="d-chips">${d.data.chords.slice(p.from, p.to).map((c, j) => chip(c, p.from + j, p)).join('')}</div></div>`).join('')
    : `<div class="d-chips">${keyChip + d.data.chords.map((c, i) => chip(c, i, d.data.parts[0])).join('')}</div>`;
  const hasInv = d.data.chords.some((c) => c.bass !== c.root);
  const listen = d.mode === 'synth' ? (multi && d.keyFound ? 'L’appli joue en boucle la partie en cours.' : 'L’appli joue l’extrait en boucle.') : 'Lance la vidéo.';
  const task = !d.keyFound && !d.done
    ? `${listen} 1) Trouve la maison : improvise pour trouver les notes qui collent (une jauge s’affiche après quelques notes), puis joue l’accord où la musique se pose, majeur ou mineur, ou touche sa case sur la boussole, et valide-le.${d.mode === 'video' ? ' Si ta version est dans une autre tonalité que l’originale, l’appli transpose le défi.' : ''}`
    : `${listen} 2) Trouve ses accords au clavier, dans l’ordre${multi ? ', partie par partie' : ''} : chaque accord juste se dévoile. La couleur suffit (Am7 compte pour Am)${hasInv ? ', mais les renversements comptent : quand la basse bouge, joue la bonne note en bas' : ''}.`;
  const vplay = d.mode === 'video' && state.player ? `<button class="btn" data-da="cwheel">${d.showWheel ? '🎬 Vidéo' : '🧭 Boussole'}</button><button class="btn" data-da="vplay">${state.player.playing() ? '❚❚ Pause' : '▶ Lecture'}</button>` : '';
  const actions = d.done
    ? `<button class="btn primary" data-da="cnext">Morceau suivant →</button>
       <button class="btn" data-da="canal">📖 Analyse</button>
       <button class="btn" data-da="csave">＋ Ajouter à mes morceaux</button>
       ${d.mode === 'synth' ? '<button class="btn" data-da="cloop">▶ Réécouter</button>' : vplay}`
    : `${d.mode === 'synth' ? `<button class="btn" data-da="cloop">${d.looping ? '⏸ Arrêter la boucle' : '▶ Écouter la boucle'}</button>` : vplay}
       ${d.cand && !d.keyFound ? `<button class="btn primary" data-da="ckeyok">✓ La maison : ${keyIn(d.cand)}</button>` : ''}
       <button class="btn" data-da="chint">💡 Indice</button>
       <button class="btn ghost" data-da="cskip">Voir la grille</button>
       ${d.mode === 'video' && d.keyFound ? '<button class="btn ghost" data-da="ckeyreset">↺ Tonalité</button>' : ''}
       ${d.mode === 'video' ? '<button class="btn ghost" data-da="cvid">Autre vidéo</button><button class="btn ghost" data-da="csynth">🎹 Au synthé</button>' : song.video ? '<button class="btn ghost" data-da="cvideo">▶ Sur la vidéo</button>' : ''}`;
  $('#d-card').innerHTML = `<div class="d-intro"><b>Consigne :</b> ${esc(task)}</div>
    <div class="d-key">${esc(lv.title)}${showKey ? ' · ' + keyIn(k) : ' · tonalité à trouver'}</div>
    <div class="d-big">${esc(song.title)} <span class="d-arrow">${esc(song.artist)}</span></div>
    ${showKey ? `<div class="d-strip-wrap"><button class="btn small ghost strip-btn ${store.settings().strip === false ? '' : 'on'}" data-da="cstrip">🎼 Les 7 accords de la gamme</button><div id="d-strip"></div></div>` : ''}
    ${chips}
    <div id="d-gauge">${gaugeHtml()}</div>
    <div class="d-msg ${d.done ? 'ok' : ''}">${d.msg || ''}</div>
    <div class="d-actions">${actions}</div>
    <div class="d-foot">Pédale : ${d.done ? 'morceau suivant' : d.mode === 'synth' ? 'lancer ou arrêter la boucle' : 'lecture / pause de la vidéo'}</div>`;
  $('#d-card').querySelectorAll('[data-da]').forEach((b) => {
    b.onclick = () => ({
      cloop: () => (d.looping ? (stopLoop(), renderDrill()) : challengeLoop()),
      chint: challengeHint, cskip: challengeSkip, cnext: () => startDrills([{ id: 'releve', song: nextChallenge(d.song, d.mode).id, mode: d.mode }], true),
      csave: challengeToSong, canal: () => openAnalysis(challengeSource(d.song, d.offset || 0)), cvid: () => showChallengeFinder(true),
      ckeyreset: challengeKeyReset, ckeyok: challengeKeyValidate,
      cwheel: () => { d.showWheel = !d.showWheel; $('.drill-wheel').classList.toggle('show-wheel', d.showWheel); renderDrill(); },
      csynth: () => setChallengeMode('synth'), cvideo: () => setChallengeMode('video'),
      vplay: () => state.player && state.player.toggle(),
      cstrip: () => { const st = store.settings(); st.strip = st.strip === false; store.save(); renderDrill(); },
    })[b.dataset.da]();
  });
  $('#d-card').querySelectorAll('[data-pm]').forEach((b) => {
    b.onclick = () => {
      if (!state.player) return;
      const m = chalMarks(d, true);
      m[b.dataset.pm] = Math.max(0, state.player.time() - 0.3);
      store.save();
      toast(d.data.parts[b.dataset.pm].name + ' : ' + fmtTime(m[b.dataset.pm]));
      renderDrill();
    };
  });
  $('#d-card').querySelectorAll('[data-pg]').forEach((b) => {
    b.onclick = () => { const p = state.player; if (!p) return; p.loop.on = false; p.seek(chalMarks(d)[b.dataset.pg]); p.play(); };
  });
  $('#d-card').querySelectorAll('[data-pl]').forEach((b) => {
    b.onclick = () => {
      const p = state.player;
      if (!p) return;
      const m = chalMarks(d);
      p.loop.a = m[b.dataset.pl]; p.loop.b = m[b.dataset.pe]; p.loop.on = true;
      p.seek(p.loop.a); p.play();
      toast(d.data.parts[b.dataset.pl].name + ' en boucle : ' + fmtTime(p.loop.a) + ' → ' + fmtTime(p.loop.b));
      renderTransport();
    };
  });
  renderStrip();
  renderKeys();
  drillWheel();
}

function challengePedal() {
  const d = state.drill;
  if (d.done) { startDrills([{ id: 'releve', song: nextChallenge(d.song, d.mode).id, mode: d.mode }], true); return; }
  if (d.mode === 'synth') { if (d.looping) { stopLoop(); renderDrill(); } else challengeLoop(); }
  else if (state.player) state.player.toggle();
}

// ───────────────────────────────────────────── démarrage

// ───────────────────────────────────────────── mémo

function showMemo() {
  leaveSong();
  state.drill = null;
  state.view = 'memo';
  const all = memoEntries(fr());
  app.innerHTML = `<div class="library memo">
    <div class="lib-head">
      <button class="btn ghost icon-btn" id="m-back" aria-label="Retour">←</button>
      <div class="brand">Mémo</div>
      <input id="m-q" type="search" placeholder="Chercher : relative, maj7, cadence, Si♭…" autocomplete="off" enterkeyhint="search">
      ${COMPASS_BTN}
    </div>
    <div class="memo-list" id="m-list"></div>
  </div>`;
  const draw = () => {
    const q = $('#m-q').value;
    const hits = searchMemo(all, q);
    $('#m-list').innerHTML = hits.length ? hits.map((e) => `<details class="memo-card ${e.lesson ? 'lesson' : ''}" ${q.trim() && hits.length <= 3 ? 'open' : ''}>
      <summary>${esc(e.title)}</summary><div class="memo-body">${e.html}</div></details>`).join('')
      : `<div class="empty">Rien trouvé pour « ${esc(q)} ».</div>`;
  };
  $('#m-q').oninput = draw;
  $('#m-back').onclick = () => { location.hash = '#/'; };
  draw();
}

/** Lien reçu d'un autre appareil (#/relier/code) : relie cet appareil sans rien taper. */
async function linkDevice(code) {
  history.replaceState(null, '', '/#/'); // le code ne reste pas dans l'adresse
  store.settings().tab = 'progres';
  store.save();
  showLibrary();
  const cur = sync.status().code;
  if (cur && cur === sync.cleanCode(code)) { toast('Cet appareil est déjà relié'); return; }
  if (cur && !confirm('Cet appareil est relié à un autre code. Le remplacer par celui du lien ? Ta progression d’ici sera réunie avec l’autre.')) return;
  const refresh = () => { if (state.view === 'library') showLibrary(); };
  try { await sync.join(code, refresh); toast('Appareil relié : progression réunie ✓'); } catch (err) { toast(err.message); }
  refresh();
}

// ───────────────────────────────────────────── jeu libre : l'oreille sur un vrai morceau, l'impro sur un backing track

const FREE = {
  ear: { icon: '🎧', title: 'Oreille sur un vrai morceau', sub: 'Un morceau au hasard : trouve sa maison et ses basses' },
  impro: { icon: '🎹', title: 'Impro sur backing track', sub: 'Une gamme, un fond musical, 5 ou 10 minutes pour jouer' },
};
const freeStats = () => (store.settings().free ||= { ear: 0, impro: 0 });
const freeDoneToday = (k) => { const s = freeStats(); return s.day === D.dayOf() && !!(s.kinds || {})[k]; };

/** Sur l'accueil : l'activité du jour (une sur deux), et l'autre en lien. */
function renderFreeToday() {
  const k = F.activityOfDay(D.dayOf()), o = k === 'ear' ? 'impro' : 'ear';
  const done = freeDoneToday(k);
  return `<div class="today-card free-card ${done ? 'done is-done' : ''}">
    <button class="free-main" data-free="${k}"><span class="h2">${FREE[k].icon} Jeu libre du jour</span><b>${FREE[k].title}</b>
      <small>${done ? 'Fait aujourd’hui ✓ · tu peux le refaire' : FREE[k].sub}</small></button>
    <button class="btn small" data-free="${o}">ou ${FREE[o].icon} ${FREE[o].title.charAt(0).toLowerCase() + FREE[o].title.slice(1)}</button></div>`;
}
const freeRow = () => `<div class="free-row">${['ear', 'impro'].map((k) => `<button class="today-card" data-free="${k}"><span class="h2">Jeu libre</span><b>${FREE[k].icon} ${FREE[k].title}</b><small>${FREE[k].sub}</small></button>`).join('')}</div>`;
const bindFree = (root) => root.querySelectorAll('[data-free]').forEach((b) => { b.onclick = () => { location.hash = '#/libre/' + b.dataset.free; }; });

function openFree(kind) {
  leaveSong();
  state.drill = null;
  state.view = 'free';
  state.scaleMode = false;
  state.live = null;
  const st = freeStats();
  state.free = { kind, phase: 'pick', notes: [], bass: [], videoId: null, title: null, home: null, heard: null };
  if (kind === 'impro') state.free.round = F.improRound(Math.random, st.impro);
  else state.free.query = F.earQuery(Math.random, st.ear);
  app.innerHTML = `<div class="drill free">
    <div class="topbar">
      <button class="btn ghost icon-btn" id="d-back" aria-label="Retour à l’accueil">←</button>
      <div class="drill-head"><b id="d-title">${FREE[kind].icon} ${FREE[kind].title}</b><span id="d-step"></span></div>
      <div class="drill-dots" id="d-dots"></div>
      <div class="xp-chip" id="xp-chip"></div>
      <span class="midi-dot"></span>${COMPASS_BTN}<button class="reload-btn" data-reload title="Recharger l’appli (dernière version)" aria-label="Recharger l’appli">⟳</button>
    </div>
    <div class="drill-main">
      <div class="drill-card" id="d-card"></div>
      <div class="drill-wheel video" id="f-video"></div>
    </div>
    <div class="keys" id="keys"></div>
  </div>`;
  renderMidiDot($('.midi-dot'));
  renderGameBar();
  $('#d-back').onclick = () => { location.hash = '#/'; };
  freeFinder();
  renderFree();
  renderKeys();
}

/** À droite : la recherche YouTube, déjà lancée sur le tirage. */
function freeFinder() {
  const f = state.free;
  if (state.player) { state.player.destroy(); state.player = null; }
  clearInterval(state.ctick);
  f.videoId = null;
  const q = f.kind === 'impro' ? F.improQuery(f.round) : f.query;
  const msg = f.kind === 'impro'
    ? `<b>Choisis un fond musical</b><br><span>${esc(F.styleOf(f.round).title)} en ${esc(T.keyName(F.improKey(f.round), fr()))} : prends une vidéo d’au moins 5 minutes.</span>`
    : '<b>Prends la version originale</b><br><span>Audio officiel ou clip : pas de tuto ni de mains au clavier, l’oreille d’abord. Les tutos sont masqués.</span>';
  $('#f-video').innerHTML = `<div class="chal-video">${videoForm(msg, q)}</div>`;
  bindFinder($('#attach'), $('#attach-results'), (v) => {
    f.videoId = v.id; f.title = v.title;
    if (f.kind === 'ear' && F.SHOWS_ANSWER.test(v.title || '')) toast('Cette vidéo semble montrer le clavier : cache-la si tu veux chercher à l’oreille');
    else if (f.kind === 'ear' && F.COMPILATION.test(v.title || '')) toast('Une compilation : le titre en haut ne dira pas quel morceau tu écoutes');
    if (f.kind === 'ear') {     f.phase = 'listen'; f.notes = []; f.heard = null; }
    const fit = f.kind === 'impro' && F.fitRound(f.round, v.title);
    if (fit) {
      f.round = fit;
      toast(`Cette vidéo est en ${T.keyName(F.improKey(fit), fr())} : la gamme s’adapte`);
    }
    mountFreeVideo();
    renderFree();
  }, f.kind === 'ear' ? F.EAR_HIDE : null);
  $('#attach').requestSubmit();
}

function mountFreeVideo() {
  const box = $('#f-video');
  box.innerHTML = `<div class="chal-video"><div class="chal-frame"><div id="dyt"></div></div>${TOOLS_HTML}</div>`;
  bindTools(box);
  state.player = new Player($('#dyt'), state.free.videoId, {
    onState: renderTransport,
    onError: () => { toast('Cette vidéo ne peut pas être lue ici : choisis-en une autre'); freeFinder(); renderFree(); },
  });
}

const chipsOf = (pcs, key) => `<span class="f-chips">${pcs.map((p, i) => `<i class="${i === 0 ? 'tonic' : ''}">${esc(T.spell(p, key, fr()))}</i>`).join('')}</span>`;

/** Les notes jouées depuis le début de l'activité, en direct. */
function freeNotes(fresh) {
  const f = state.free;
  if (!f || !fresh.length) return;
  if (f.kind === 'impro') {
    if (f.phase !== 'play') return;
    f.notes.push(...fresh);
    const el = $('#f-live');
    if (el) el.innerHTML = improLive();
    return;
  }
  if (!f.videoId || f.phase === 'done') return;
  f.notes.push(...fresh);
  if (f.phase === 'listen') { const h = C.homeOf(state.held); if (h) f.heard = h; }
  if (f.phase === 'bass') {
    const lo = Math.min(...fresh);
    if (lo < 60 && f.bass[f.bass.length - 1] !== T.pc(lo) && f.bass.length < 8) f.bass.push(T.pc(lo));
  }
  renderFree();
}

function freePedal() {
  const f = state.free;
  if (f && f.kind === 'ear' && f.phase === 'listen' && f.heard) setHome(f.heard);
}

function setHome(h) {
  const f = state.free;
  f.home = h; f.phase = 'bass'; f.bass = [];
  renderFree();
}

function improLive() {
  const f = state.free;
  const set = new Set(F.improPcs(f.round));
  const n = f.notes.length, inN = f.notes.filter((x) => set.has(T.pc(x))).length;
  return n ? `${n} note${n > 1 ? 's' : ''} jouée${n > 1 ? 's' : ''} · <b>${Math.round((100 * inN) / n)} %</b> dans la gamme` : 'Lance la vidéo et joue : rien ne t’interrompra.';
}

function earGaugeHtml() {
  const f = state.free;
  if (f.notes.length < 6) return '';
  const got = F.earGauge(f.notes);
  const col = got === 7 ? 'good' : got >= 4 ? 'mid' : 'bad';
  const txt = got === 7 ? 'Les 7 notes d’une même gamme, d’affilée : cherche maintenant celle où la musique se pose.'
    : got <= 1 ? 'Ta dernière note sort de la série : elle repart de zéro.'
    : `${got} notes sur 7 d’une même gamme, d’affilée : cherche les autres.`;
  return `<div class="gauge ${col}"><span class="gauge-bar"><i style="width:${Math.round((100 * got) / 7)}%"></i></span><b>${got}/7</b><small>${txt}</small></div>`;
}

/** Le miroir : à quelle gamme font penser les notes jouées, comparé à la maison choisie. */
function mirrorHtml(f) {
  const m = F.earMirror(f.notes);
  if (!m) return 'Joue encore quelques notes sur le morceau : je te dirai à quelle gamme elles font penser.';
  const h = f.home, kn = esc(T.keyName(m.key, fr()));
  if (m.key.tonic === h.tonic && m.key.mode === h.mode) return `✓ Tes notes vont dans le même sens : elles font penser à <b>${kn}</b>.`;
  const rel = h.mode !== m.key.mode && T.pc(h.tonic + (h.mode === 'major' ? 9 : 3)) === m.key.tonic;
  if (rel) return `Tes notes vont avec ta gamme ; on pourrait aussi la lire depuis <b>${kn}</b>, sa relative (mêmes notes). C’est la note où la musique se pose qui tranche : réécoute la fin d’une phrase.`;
  return `Tes notes font plutôt penser à <b>${kn}</b>. Réécoute la note où la musique se pose, puis rejoue la gamme de ta maison sur le morceau : si des notes sonnent faux, change de maison.`;
}

function renderFree() {
  renderPocket();
  const f = state.free;
  const card = $('#d-card');
  if (!f || !card) return;
  $('#d-step').textContent = f.kind === 'impro' ? `${F.styleOf(f.round).title} · ${T.keyName(F.improKey(f.round), fr())}` : '';
  let html = '';
  if (f.kind === 'impro') {
    const key = F.improKey(f.round), st = F.styleOf(f.round), kn = esc(T.keyName(key, fr()));
    if (f.phase === 'pick') {
      html = `<div class="d-key">🎹 Impro sur backing track</div>
        <div class="d-big">${esc(st.title)} en ${kn}</div>
        <div class="d-sub">La ${esc(st.scale)} est allumée sur le clavier : ${chipsOf(F.improPcs(f.round), key)}</div>
        <div class="d-sub">${f.videoId ? 'Le fond musical est prêt.' : 'Choisis un fond musical à droite (ou joue sans).'} Puis lance le chrono : pas d’interruption, explore, trompe-toi, recommence. Le bilan vient à la fin.</div>
        <div class="d-actions"><button class="btn primary" data-fa="go5">▶ 5 min</button><button class="btn" data-fa="go10">▶ 10 min</button>
          <button class="btn" data-fa="redraw">🎲 Autre tirage</button>${f.videoId ? '<button class="btn" data-fa="video">Autre vidéo</button>' : ''}</div>`;
    } else if (f.phase === 'play') {
      html = `<div class="d-key">${esc(st.title)} en ${kn}</div>
        <div class="d-big f-timer" id="f-timer">${fmtTime((f.end - Date.now()) / 1000)}</div>
        <div class="d-sub">${chipsOf(F.improPcs(f.round), key)}</div>
        <div class="d-msg" id="f-live">${improLive()}</div>
        <div class="d-actions"><button class="btn" data-fa="stop">■ Terminer</button></div>`;
    } else {
      const r = f.report, name = (p) => esc(T.spell(p, key, fr()));
      html = `<div class="d-key">Bilan · ${esc(st.title)} en ${kn}</div>
        <div class="d-big">${r.total ? r.inPct + ' %' : '—'}<small class="f-unit"> dans la gamme</small></div>
        <div class="d-sub">${r.total} note${r.total > 1 ? 's' : ''} en ${f.played} min${f.gained ? ` · <b>+${f.gained} points</b>` : ''}</div>
        ${r.top.length ? `<div class="d-sub">Tes notes préférées : ${r.top.map((x) => `<b>${name(x.pc)}</b> (${esc(x.deg)}) ×${x.n}`).join(', ')}</div>` : ''}
        ${r.total && r.never.length > 3 ? `<div class="d-sub">Jamais jouées : ${r.never.map(name).join(', ')}</div>` : ''}
        <ul class="f-tips">${r.tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
        <div class="d-actions"><button class="btn primary" data-fa="again">↻ Encore, même fond</button><button class="btn" data-fa="redraw">🎲 Autre tirage</button><button class="btn" data-fa="home">Accueil</button></div>`;
    }
  } else if (!f.videoId) {
    html = `<div class="d-key">🎧 L’oreille sur un vrai morceau</div>
      <div class="d-big">Choisis un morceau</div>
      <div class="d-sub">À droite, un morceau connu tiré au hasard (ou un de ta playlist). Sur ce morceau, tu chercheras sans aide :</div>
      <ol class="f-steps"><li>la note où la musique se pose (la maison) ;</li><li>les notes qui vont avec (la gamme) ;</li><li>la basse des premiers accords.</li></ol>
      <div class="d-sub">Pas de réponse officielle : l’appli te renvoie un miroir de ce que tu as joué.</div>
      <div class="d-actions"><button class="btn" data-fa="redraw">🎲 Autre morceau</button></div>`;
  } else if (f.phase === 'listen') {
    const hn = f.heard ? esc(T.keyName(f.heard, fr())) : '';
    html = `<div class="d-key">${esc(f.title || 'Ton morceau')}</div>
      <ol class="f-steps">
        <li>Écoute 30 secondes sans jouer.</li>
        <li>Trouve la note où la musique se pose : souvent la dernière note d’une phrase.</li>
        <li>Cherche les notes qui vont avec, en jouant par-dessus.</li>
        <li>Joue l’accord de la maison (majeur ou mineur), puis valide.</li></ol>
      ${earGaugeHtml()}
      <div class="d-msg">${f.heard ? `Accord de maison entendu : <b>${hn}</b>. Valide-le si c’est ta maison (ou appuie sur la pédale).` : 'Joue l’accord de ta maison (3 notes) pour pouvoir le valider.'}</div>
      <div class="d-actions">${f.heard ? `<button class="btn primary" data-fa="home-ok">✓ Ma maison : ${hn}</button>` : ''}
        <button class="btn" data-fa="video">Autre vidéo</button><button class="btn" data-fa="finish">Terminer</button></div>`;
  } else {
    const key = f.home, kn = esc(T.keyName(key, fr()));
    const done = f.phase === 'done';
    html = `<div class="d-key">${esc(f.title || 'Ton morceau')}</div>
      <div class="d-big">${kn}</div>
      <div class="d-sub">${mirrorHtml(f)}</div>
      ${done ? '' : '<div class="d-sub"><b>Dernière mission :</b> relève la basse des 3 ou 4 premiers accords. Joue-les une à une à la main gauche, sous le Do du milieu : elles s’écrivent ici, avec leur degré.</div>'}
      <div class="f-bass">${f.bass.length ? f.bass.map((p) => `<span class="f-chip"><b>${esc(T.spell(p, key, fr()))}</b><i>${F.bassDegree(p, key)}</i></span>`).join('<span class="f-arrow">→</span>') : '<span class="f-empty">Les basses apparaîtront ici</span>'}</div>
      ${(() => { const sp = (p) => T.spell(T.pc(p), key, fr()); const hs = [...new Set(f.bass.map((p) => F.bassHint(p, key, sp)).filter(Boolean))]; return hs.length ? `<div class="f-hints">${hs.map((h) => `<p>💡 ${esc(h)}</p>`).join('')}</div>` : ''; })()}
      ${done ? '' : `<details class="f-help"><summary>Tu n’entends pas la basse ?</summary><ul>
        <li>Ralentis (×0,75) et fais une boucle A–B sur un ou deux accords.</li>
        <li>Joue une note grave, puis glisse d’un demi-ton à la fois : la bonne se fond dans le son, les autres frottent.</li>
        <li>La basse change en général en même temps que l’accord, et retombe souvent sur la maison en fin de phrase.</li>
        <li>Mix trop chargé ? Prends un autre morceau (🎲) : ceux au piano ou à la guitare s’entendent mieux. Tu peux aussi terminer sans les basses.</li></ul></details>`}
      ${done ? `<div class="d-sub">Bravo, une écoute de plus${f.gained ? ` · <b>+${f.gained} points</b>` : ''}. Tu peux garder ce morceau pour relever toute sa grille.</div>` : ''}
      <div class="d-actions">${done ? '<button class="btn primary" data-fa="redraw">🎲 Un autre morceau</button><button class="btn" data-fa="keep">➕ Ajouter à mes morceaux</button><button class="btn" data-fa="home">Accueil</button>'
        : '<button class="btn primary" data-fa="finish">✓ Terminer</button><button class="btn" data-fa="clear">↺ Effacer les basses</button><button class="btn" data-fa="rehome">Changer de maison</button>'}</div>`;
  }
  card.innerHTML = html;
  card.querySelectorAll('[data-fa]').forEach((b) => { b.onclick = () => freeAction(b.dataset.fa); });
}

function freeAction(a) {
  const f = state.free;
  if (a === 'home') { location.hash = '#/'; return; }
  if (a === 'video') { freeFinder(); if (f.kind === 'ear') f.phase = 'listen'; renderFree(); return; }
  if (a === 'redraw') {
    const st = freeStats();
    if (f.kind === 'impro') f.round = F.improRound(Math.random, st.impro, f.round);
    else { f.query = F.earQuery(Math.random, st.ear, f.query); f.home = null; f.bass = []; f.phase = 'listen'; }
    f.phase = f.kind === 'impro' ? 'pick' : 'listen';
    freeFinder(); renderFree(); renderKeys();
    return;
  }
  if (a === 'go5' || a === 'go10' || a === 'again') {
    if (a !== 'again') f.mins = a === 'go5' ? 5 : 10;
    f.phase = 'play'; f.notes = []; f.end = Date.now() + f.mins * 60e3; f.start = Date.now();
    if (state.player && !state.player.playing()) state.player.toggle();
    clearInterval(state.ftick);
    state.ftick = setInterval(() => {
      const left = (f.end - Date.now()) / 1000;
      const el = $('#f-timer');
      if (el) el.textContent = fmtTime(left);
      if (left <= 0) freeAction('stop');
    }, 500);
    renderFree();
    return;
  }
  if (a === 'stop') {
    clearInterval(state.ftick);
    if (state.player && state.player.playing()) state.player.toggle();
    f.played = Math.max(1, Math.round((Date.now() - f.start) / 60e3));
    f.report = F.improReport(f.notes, f.round);
    f.phase = 'report';
    f.gained = f.report.total >= 20 ? (f.played >= 8 ? 30 : 20) : 0;
    freeDone('impro', f.gained);
    renderFree();
    if (f.report.total >= 20) playChime();
    return;
  }
  if (a === 'home-ok' && f.heard) { setHome(f.heard); return; }
  if (a === 'rehome') { f.home = null; f.heard = null; f.phase = 'listen'; renderFree(); return; }
  if (a === 'clear') { f.bass = []; renderFree(); return; }
  if (a === 'finish') {
    if (!f.home) { location.hash = '#/'; return; }
    f.phase = 'done';
    f.gained = 20;
    freeDone('ear', f.gained);
    renderFree();
    playChime();
    return;
  }
  if (a === 'keep') {
    const song = songForVideo(f.videoId, f.title);
    if (!song.key && f.home) { song.key = f.home; store.touch(song); }
    toast('Dans tes morceaux : tu pourras y relever toute sa grille');
  }
}

function freeDone(kind, xp) {
  const st = freeStats(), day = D.dayOf();
  if (st.day !== day) { st.day = day; st.kinds = {}; }
  st.kinds[kind] = true;
  st[kind] = (st[kind] || 0) + 1;
  store.save();
  if (xp) addXp({ xp, solved: false });
  renderGameBar();
}

function route() {
  if (state.an) closeAnalysis();
  routeView();
  state.pocketTap = null;
  renderPocket();
}
function routeView() {
  const lk = location.hash.match(/^#\/relier\/([\w-]+)/);
  if (lk) { linkDevice(lk[1]); return; }
  if (location.hash === '#/memo') { showMemo(); return; }
  if (location.hash === '#/seance') { openDrills(); return; }
  const fm = location.hash.match(/^#\/libre\/(ear|impro)$/);
  if (fm) { openFree(fm[1]); return; }
  const m = location.hash.match(/^#\/morceau\/([\w-]+)/);
  if (m && store.getSong(m[1])) openSong(m[1]);
  else showLibrary();
}
window.addEventListener('hashchange', route);
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && state.an) { closeAnalysis(); return; }
  if (state.view !== 'song' || e.target.tagName === 'INPUT') return;
  if (e.key === 'Enter') { e.preventDefault(); addLive(); }
  if (e.key === ' ') { e.preventDefault(); transport('play'); }
  if (e.key === 'Escape') { midi.releaseAll(); }
});
midi.start();
takeShared();
// Synchro entre appareils : si un autre appareil a apporté du nouveau, on rafraîchit l'accueil.
sync.start(() => { if (state.view === 'library' && !(document.activeElement && document.activeElement.tagName === 'INPUT')) showLibrary(); });
route();
// rend l'appli installable (voir sw.js)
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});

// ───────────────────────────────────────────── analyse d'un morceau (📖)
function challengeSource(id, offset = 0) {
  const s = C.songById(id);
  const base = C.makeChallenge(s);
  return {
    title: s.title + ' · ' + s.artist, key: base.key, why: C.ANALYSES[id] || null, barDur: (s.beats || 4) * 60 / (s.bpm || 90), shift: offset,
    parts: base.parts.map((p) => ({ name: p.name || 'La grille', chords: base.bars.slice(p.barFrom, p.barTo) })),
  };
}
function songSource(song) {
  const key = songKey(song);
  const parts = song.sections.filter((x) => x.chords && x.chords.length).map((x, i) => ({ name: x.name || 'Partie ' + (i + 1), chords: x.chords }));
  if (!key || !parts.length) return null;
  return { title: song.title, key, why: null, barDur: null, shift: 0, parts };
}
function openAnalysis(src) {
  if (state.an && state.an.stop) state.an.stop();
  state.an = { src, part: 0, shift: src.shift || 0, loop: false, stop: null };
  renderAnalysis();
}
function closeAnalysis() {
  if (!state.an) return;
  if (state.an.stop) state.an.stop();
  state.an = null;
  const el = document.getElementById('analysis');
  if (el) el.remove();
}
function anLight(i, cls = 'live') {
  const el = document.getElementById('analysis');
  if (!el) return;
  el.querySelectorAll('.an-card.' + cls).forEach((c) => c.classList.remove(cls));
  if (i !== null && i >= 0) { const c = el.querySelector(`.an-card[data-i="${i}"]`); if (c) c.classList.add(cls); }
}
function anPlay(speed) {
  const a = state.an;
  if (a.stop) a.stop();
  const dur = speed === 'slow' ? 1.6 : Math.max(0.6, Math.min(2.4, a.src.barDur || 1));
  const go = () => {
    a.stop = playSequence(a.steps.map((st) => ({ midis: [st.lh, ...st.rh], dur })), (i) => anLight(i), () => { anLight(null); a.stop = null; if (a.loop && state.an === a) go(); });
  };
  go();
}
function anPlayed(notes) {
  const a = state.an;
  if (!a || !a.steps || notes.length < 3) return;
  const i = a.steps.findIndex((st) => J.matches(notes, st.ch));
  anLight(i, 'played');
}
/** La note de la gamme la plus proche (pour entendre ce que change une note hors gamme). */
function inScaleNeighbour(p, key) {
  const sc = T.SCALES[key.mode === 'minor' ? 'minor' : 'major'].map((x) => T.pc(key.tonic + x));
  return sc.includes(T.pc(p - 1)) ? T.pc(p - 1) : sc.includes(T.pc(p + 1)) ? T.pc(p + 1) : null;
}
function renderAnalysis() {
  const a = state.an;
  const src = a.src;
  const key = { tonic: T.pc(src.key.tonic + a.shift), mode: src.key.mode };
  const part = src.parts[Math.min(a.part, src.parts.length - 1)];
  const r = AN.analyzePart(part.chords.map((c) => AN.shiftChord(c, a.shift)), key, fr());
  a.steps = r.steps;
  let el = document.getElementById('analysis');
  if (!el) { el = document.createElement('div'); el.id = 'analysis'; document.body.appendChild(el); }
  const L = (st, m) => esc(st.labels[m]);
  const cards = r.steps.map((st, i) => `<div class="an-card ${st.out ? 'v' : ''}" data-i="${i}">
      <div class="an-head"><span class="n">${esc(st.name)}</span><span class="r ${fnClass(T.analyze(st.ch, key))}">${esc(st.roman)}</span><span class="f">${esc(st.fn)}</span><span class="b">basse : ${L(st, st.lh)}</span></div>
      ${AN.keyboardSvg(st)}
      <div class="an-foot"><button class="btn small" data-an-play="${i}" aria-label="Écouter ${esc(st.name)}">▶</button><span>Main droite : <b>${st.rh.map((m) => L(st, m)).join(' · ')}</b></span></div>
      ${st.out ? `<div class="an-out">${esc(st.out.text)}</div>` : ''}
    </div>`).join('');
  const n = r.voices ? r.voices.length : 0;
  const vname = (j) => (j === 0 ? 'Haut' : j === n - 1 ? 'Pouce' : n === 3 ? 'Milieu' : j + 1 + 'e voix');
  const voices = r.voices ? `<h3>Les voix de la main droite</h3>
    <p class="an-sub">${r.smooth ? 'Chaque doigt glisse d’une ou deux touches d’un accord à l’autre : la main reste au même endroit.' : 'Comment chaque doigt passe d’un accord au suivant.'}</p>
    <div class="an-voices" style="grid-template-columns:auto repeat(${r.steps.length}, minmax(0, 1fr))">
      <span></span>${r.steps.map((st) => `<span class="h">${esc(st.name)}</span>`).join('')}
      ${r.voices.map((row, j) => `<span class="lab">${vname(j)}</span>${row.map((x, i) => `<span class="${r.steps[i].hot.includes(r.steps[i].rh[n - 1 - j]) ? 'x' : ''}">${esc(x)}</span>`).join('')}`).join('')}
      <span class="lab">Basse</span>${r.steps.map((st) => `<span class="bs">${L(st, st.lh)}</span>`).join('')}
    </div>` : '';
  const hotStep = r.steps.find((st) => st.out);
  const outs = r.steps.filter((st) => st.out);
  const tries = [
    `Main gauche seule : <b>${r.bass.names.map(esc).join(' – ')}</b>. Chante-la avec la vidéo.`,
    `Main droite seule : les positions du schéma. ${r.smooth ? 'Garde la main au même endroit, seuls les doigts glissent.' : 'Enchaîne-les lentement.'}`,
    'Les deux mains ensemble, lentement, puis avec 🔁 en boucle.',
  ];
  if (hotStep) {
    const m = hotStep.hot[0], nb = inScaleNeighbour(m, key);
    if (nb !== null) tries.push(`Sur <b>${esc(hotStep.name)}</b>, joue une fois <b>${esc(T.spell(nb, key, fr()))}</b> au lieu de <b>${L(hotStep, m)}</b> (la note rouge) : écoute ce qu’elle change.`);
  }
  tries.push(`En impro : les notes de <b>${esc(T.keyName(key, fr()))}</b> marchent partout${outs.length ? ', et ' + outs.map((st) => `<b>${st.hot.map((m) => L(st, m)).join(', ')}</b> sur ${esc(st.name)}`).join(', ') : ''}.`);
  el.innerHTML = `<div class="an">
    <div class="an-top">
      <button class="btn ghost icon-btn" data-an="close" aria-label="Fermer l’analyse">←</button>
      <div class="an-title"><span class="h2">📖 Analyse</span><b>${esc(src.title)}</b></div>
      <div class="an-key"><button class="btn small" data-an="down" aria-label="Un demi-ton plus bas">−</button><b>${esc(T.keyName(key, fr()))}</b><button class="btn small" data-an="up" aria-label="Un demi-ton plus haut">+</button></div>
    </div>
    <p class="an-sub">Ta version sonne plus haut ou plus bas ? − et + transposent toute l’analyse.</p>
    ${src.parts.length > 1 ? `<div class="an-parts">${src.parts.map((p, i) => `<button class="btn small ${i === a.part ? 'on' : ''}" data-an-part="${i}">${esc(p.name)}</button>`).join('')}</div>` : ''}
    ${r.patterns.map((p) => { const ex = p.ex.split(', ').filter((x) => !src.title.toLowerCase().includes(x.toLowerCase())); return `<div class="an-pat"><b>${esc(p.name)}</b> · ${esc(p.roman)}${p.rotated ? ' · ici, la boucle démarre ailleurs' : ''}${ex.length ? `<small>Comme dans : ${esc(ex.join(', '))}</small>` : ''}</div>`; }).join('')}
    ${r.bass.text ? `<div class="an-bass">${esc(r.bass.text)}</div>` : ''}
    <div class="an-play">
      <button class="btn primary" data-an="slow">▶ La grille, lentement</button>
      <button class="btn" data-an="tempo">▶ Au tempo</button>
      <button class="btn ${a.loop ? 'on' : ''}" data-an="loop" aria-pressed="${a.loop}">🔁 En boucle</button>
      <span class="an-legend"><i class="lh"></i>main gauche <i class="rh"></i>main droite <i class="hot"></i>hors gamme</span>
    </div>
    <div class="an-grid">${cards}</div>
    ${voices}
    <div class="an-two">
      <div><h3>Sur la boussole</h3><div class="an-wheel">${renderWheel({ key, live: null, path: r.steps.map((st) => st.ch), fr: fr() })}</div></div>
      <div>${src.why ? `<h3>Pourquoi ça marche</h3>${src.why.map((l) => `<p>${esc(l)}</p>`).join('')}` : ''}
        <h3>À tester au piano</h3><ol>${tries.map((t) => `<li>${t}</li>`).join('')}</ol></div>
    </div>
  </div>`;
  el.querySelector('[data-an="close"]').onclick = closeAnalysis;
  el.querySelector('[data-an="down"]').onclick = () => { if (a.stop) a.stop(); a.shift--; renderAnalysis(); };
  el.querySelector('[data-an="up"]').onclick = () => { if (a.stop) a.stop(); a.shift++; renderAnalysis(); };
  el.querySelector('[data-an="slow"]').onclick = () => anPlay('slow');
  el.querySelector('[data-an="tempo"]').onclick = () => anPlay('tempo');
  el.querySelector('[data-an="loop"]').onclick = () => { a.loop = !a.loop; if (!a.loop && a.stop) { a.stop(); anLight(null); a.stop = null; } renderAnalysis(); };
  el.querySelectorAll('[data-an-part]').forEach((b) => { b.onclick = () => { if (a.stop) a.stop(); a.part = +b.dataset.anPart; renderAnalysis(); }; });
  el.querySelectorAll('[data-an-play]').forEach((b) => { b.onclick = () => { const st = a.steps[+b.dataset.anPlay]; playChord([st.lh, ...st.rh]); anLight(+b.dataset.anPlay); }; });
}

// ───────────────────────────────────────────── boussole de poche (bouton 🧭, sur tous les écrans)
function pocketCtx() {
  const d = state.drill;
  if (state.view === 'drill' && d) {
    if (d.lesson) return { key: d.def.id === 'mineur' || d.def.id === 'mineures' ? { tonic: 9, mode: 'minor' } : { tonic: d.def.id === 'majeures' ? 7 : 0, mode: 'major' }, live: true, where: true };
    if (!d.data) return { key: null, live: true, where: true };
    if (d.done) return { key: d.data.key, live: true, where: true };
    // Pas de réponse soufflée : mêmes règles que la boussole de l'exercice.
    if (d.def.id === 'releve') return { key: d.keyFound ? d.data.key : null, live: true, where: !!d.keyFound };
    const hide = (d.inv && d.def.kind !== 'degseq' && d.def.kind !== 'degree') || ((d.def.id === 'oreille' || d.def.kind === 'degree' || d.def.kind === 'degseq') && !d.hint);
    const ear = d.def.kind === 'ear' || !!d.inv;
    if (d.data.circle) return { key: d.data.circleKind === 'song' ? d.data.key : null, live: true, where: true };
    return { key: hide ? null : d.data.wheelKey || d.data.key, live: !ear, where: !hide && !ear };
  }
  return { key: nowKey(), live: true, where: true };
}
function renderPocket() {
  const st = store.settings();
  document.querySelectorAll('[data-compass]').forEach((b) => b.classList.toggle('on', !!st.pocket));
  let el = document.getElementById('pocket');
  if (!st.pocket) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'pocket'; document.body.appendChild(el); }
  el.className = 'pocket' + (st.pocketLeft ? ' left' : '');
  const c = pocketCtx();
  const k = c.key;
  const where = c.where && !!st.where;
  const wn = where ? state.whereNotes || [] : [];
  const homes = where && wn.length ? T.keysContaining(wn) : null;
  const ref = k || { tonic: 0, mode: 'major' };
  const names = [...new Set(wn.map(T.pc))].map((p) => T.spell(p, ref, fr())).join(' ');
  const tap = state.pocketTap;
  let live = where ? null : tap || (c.live ? state.live : null);
  if (live && !tap && k) { const la = T.analyze(live, k); if (la && la.rootless) live = la.rootless; }
  let center = null;
  if (homes) center = { name: String(homes.length), sub: homes.length > 1 ? 'tonalités' : homes.length ? 'tonalité' : 'aucune gamme' };
  else if (where) center = { name: '?', sub: 'joue une note' };
  else if (live) center = { name: esc(T.chordName(k ? T.nameInKey(live, k) : live, k, fr())), sub: tap ? 'écouté' : 'joué' };
  el.innerHTML = `<div class="pocket-head"><b>🧭 ${k ? esc(T.keyName(k, fr())) : 'Boussole'}</b>
      <button data-pk="where" class="${where ? 'on' : ''}" ${c.where ? 'title="Dans quelles tonalités vit ce que tu joues ?"' : 'disabled title="Pas pendant la recherche : ce serait la réponse"'}>🔍</button>
      <button data-pk="side" title="Changer de côté" aria-label="Changer de côté">⇆</button>
      <button data-pk="close" aria-label="Fermer la boussole">✕</button></div>
    <div class="pocket-wheel">${renderWheel({ key: homes ? null : k, live, path: [], fr: fr(), homes, center })}</div>
    ${homes ? `<div class="pocket-info">${homes.length ? `${esc(names)} : dans ${homes.map((t) => esc(T.keyName({ tonic: t, mode: 'major' }, fr()).replace(' majeur', ''))).join(', ')} (majeur) et leurs relatives.` : 'Ces notes ne tiennent dans aucune gamme majeure.'}</div>` : where ? '<div class="pocket-info">Joue une ou plusieurs notes : la boussole montre les gammes où elles vivent.</div>' : ''}`;
  el.querySelector('[data-pk="close"]').onclick = () => { st.pocket = false; store.save(); renderPocket(); };
  el.querySelector('[data-pk="side"]').onclick = () => { st.pocketLeft = !st.pocketLeft; store.save(); renderPocket(); };
  el.querySelector('[data-pk="where"]').onclick = () => { st.where = !st.where; store.save(); renderPocket(); if (state.view === 'song') renderWheelBox(); };
  // Toucher un accord de la roue : on l'entend, et son nom s'affiche au centre.
  el.querySelectorAll('.seg').forEach((seg) => {
    seg.onclick = () => {
      const ch = { root: +seg.dataset.root, quality: seg.dataset.quality, bass: +seg.dataset.root };
      playChord(J.voice(ch));
      state.pocketTap = ch;
      if (st.where) { st.where = false; store.save(); }
      renderPocket();
    };
  });
}
document.addEventListener('click', (e) => {
  if (!e.target.closest('[data-compass]')) return;
  const st = store.settings(); st.pocket = !st.pocket; store.save(); renderPocket();
});

// Bouton ⟳ des barres du haut : recharger l'appli sur la même page, dans sa dernière version.
document.addEventListener('click', (e) => { if (e.target.closest('[data-reload]')) location.reload(); });
