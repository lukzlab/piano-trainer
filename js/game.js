// Le jeu autour du travail : points, niveaux, objectif du jour, maîtrise des tonalités, badges, défi du jour.
// Rien ici ne touche au navigateur : tout se calcule à partir des données enregistrées (testable).
//
// Les compteurs sont rangés par appareil (stats[appareil]) : chaque appareil n'écrit que dans le sien,
// si bien que deux tablettes synchronisées s'additionnent sans jamais compter deux fois la même réponse.

import { STEPS, INV, canReverse } from './path.js';
import { SONGS } from './challenges.js';

// ───────────────────────── points

export const XP = { clean: 10, solved: 4, stepValidated: 50, songClean: 30, songSolved: 15 };

/** Points d'une réponse. combo = nombre de réussites du premier coup d'affilée, celle-ci comprise. */
export function roundXp(clean, combo = 0, daily = false) {
  const base = clean ? XP.clean + (combo >= 3 ? Math.min(10, 2 * (combo - 2)) : 0) : XP.solved;
  return daily ? base * 2 : base;
}

// ───────────────────────── niveaux

export const LEVEL_TITLES = ['Curieux', 'Apprenti', 'Débrouillard', 'Musicien', 'Accompagnateur', 'Arrangeur',
  'Improvisateur', 'Jazzman', 'Virtuose', 'Maestro'];

/** Points qu'il faut pour atteindre le niveau n : 0, 100, 300, 600, 1000… */
export const xpFor = (n) => 50 * n * (n - 1);

export function levelOf(xp) {
  let n = 1;
  while (xpFor(n + 1) <= xp) n++;
  const from = xpFor(n), to = xpFor(n + 1);
  return { n, title: LEVEL_TITLES[Math.min(n, LEVEL_TITLES.length) - 1], from, to, pct: Math.round((100 * (xp - from)) / (to - from)) };
}

// ───────────────────────── compteurs par appareil

export const emptyStats = () => ({ rev: 0, days: {}, keys: {}, combo: 0 });

/** Ajoute une réponse aux compteurs de cet appareil. key = {tonic, mode} ou null. */
export function record(st, day, { xp = 0, clean = false, solved = true, key = null, combo = 0, daily = false }) {
  const d = (st.days[day] ||= { xp: 0, ok: 0, first: 0 });
  d.xp += xp;
  if (solved) d.ok++;
  if (clean) d.first++;
  if (daily) d.daily = true;
  if (key) {
    const k = (st.keys[keyId(key)] ||= { ok: 0, miss: 0 });
    if (clean) k.ok++; else k.miss++;
  }
  st.combo = Math.max(st.combo || 0, combo);
  st.rev = (st.rev || 0) + 1;
  return st;
}

export const keyId = (key) => key.tonic + (key.mode === 'minor' ? 'm' : 'M');

/** Additionne les appareils. */
export function aggregate(stats = {}) {
  const out = { xp: 0, ok: 0, first: 0, days: {}, keys: {}, combo: 0 };
  for (const st of Object.values(stats)) {
    for (const [day, d] of Object.entries(st.days || {})) {
      const o = (out.days[day] ||= { xp: 0, ok: 0, first: 0 });
      o.xp += d.xp || 0; o.ok += d.ok || 0; o.first += d.first || 0;
      if (d.daily) o.daily = true;
      out.xp += d.xp || 0; out.ok += d.ok || 0; out.first += d.first || 0;
    }
    for (const [k, v] of Object.entries(st.keys || {})) {
      const o = (out.keys[k] ||= { ok: 0, miss: 0 });
      o.ok += v.ok || 0; o.miss += v.miss || 0;
    }
    out.combo = Math.max(out.combo, st.combo || 0);
  }
  return out;
}

// ───────────────────────── maîtrise d'une tonalité (0 = jamais travaillée … 4 = solide)

export function mastery(k) {
  if (!k) return 0;
  const n = k.ok + k.miss;
  if (!n) return 0;
  const rate = k.ok / n;
  if (n < 3 || rate < 0.6) return 1;
  if (n < 8 || rate < 0.8) return 2;
  if (n < 20 || rate < 0.9) return 3;
  return 4;
}

export const MASTERY_LABELS = ['pas encore travaillée', 'découverte', 'en progrès', 'bien partie', 'solide'];

/** Les tonalités déjà travaillées où il se trompe le plus. */
export function weakKeys(keys, n = 3) {
  return Object.entries(keys)
    .filter(([, v]) => v.ok + v.miss >= 2 && mastery(v) < 3)
    .sort((a, b) => a[1].ok / (a[1].ok + a[1].miss) - b[1].ok / (b[1].ok + b[1].miss))
    .slice(0, n)
    .map(([id]) => ({ tonic: parseInt(id, 10), mode: id.endsWith('m') ? 'minor' : 'major' }));
}

// ───────────────────────── jours joués

/** Jours où il a travaillé : séances enregistrées et points gagnés. */
export function playedDays(history = [], agg = { days: {} }) {
  const s = new Set(history.map((h) => h.day));
  for (const [day, d] of Object.entries(agg.days)) if (d.ok || d.xp) s.add(day);
  return [...s].sort();
}

const toDate = (day) => new Date(day + 'T12:00:00');
const dayDiff = (a, b) => Math.round((toDate(b) - toDate(a)) / 86400000);

export function bestRun(days) {
  let best = 0, run = 0;
  days.forEach((d, i) => { run = i && dayDiff(days[i - 1], d) === 1 ? run + 1 : 1; best = Math.max(best, run); });
  return best;
}

/** Semaines (du lundi au dimanche) où il a joué au moins `goal` jours. */
export function goodWeeks(days, goal = 4) {
  const weeks = {};
  for (const d of days) {
    const t = toDate(d);
    const monday = new Date(t); monday.setDate(t.getDate() - ((t.getDay() + 6) % 7));
    const w = monday.toISOString().slice(0, 10);
    weeks[w] = (weeks[w] || 0) + 1;
  }
  return Object.values(weeks).filter((n) => n >= goal).length;
}

// ───────────────────────── badges

const majorsSolid = (keys) => Array.from({ length: 12 }, (_, t) => mastery(keys[t + 'M'])).filter((m) => m >= 2).length;
const touched = (keys) => Object.values(keys).filter((k) => k.ok + k.miss > 0).length;
const songsDone = (ch) => Object.values(ch).filter((x) => x.synth || x.video).length;
const validated = (path) => STEPS.filter((s) => s.kind !== 'drills' && path[s.id]?.validated).length;
const reversed = (path) => STEPS.filter((s) => canReverse(s) && path[s.id + INV]?.validated).length;
const STEP_COUNT = STEPS.filter((s) => s.kind !== 'drills').length;

/** Chaque badge : un test sur l'état, et un « où j'en suis » pour ceux qui ne sont pas encore gagnés. */
export const BADGES = [
  { id: 'premiers-pas', icon: '🎹', title: 'Premiers pas', desc: 'Faire une première séance', got: (c) => c.days.length >= 1 },
  { id: 'semaine', icon: '📅', title: 'Semaine tenue', desc: 'Jouer 4 jours dans la même semaine', got: (c) => c.weeks >= 1 },
  { id: 'regulier', icon: '🗓️', title: 'Régulier', desc: 'Tenir 4 semaines à 4 jours ou plus', got: (c) => c.weeks >= 4, prog: (c) => [c.weeks, 4] },
  { id: 'serie7', icon: '🔥', title: '7 jours d’affilée', desc: 'Jouer 7 jours de suite', got: (c) => c.run >= 7, prog: (c) => [c.run, 7] },
  { id: 'jours30', icon: '🌱', title: '30 jours de piano', desc: 'Travailler 30 jours au total', got: (c) => c.days.length >= 30, prog: (c) => [c.days.length, 30] },
  { id: 'objectif10', icon: '🎯', title: 'Dans le mille', desc: 'Atteindre l’objectif du jour 10 fois', got: (c) => c.goalDays >= 10, prog: (c) => [c.goalDays, 10] },
  { id: 'ok100', icon: '✅', title: 'Cent bonnes réponses', desc: '100 exercices réussis', got: (c) => c.agg.ok >= 100, prog: (c) => [c.agg.ok, 100] },
  { id: 'ok1000', icon: '🏅', title: 'Mille bonnes réponses', desc: '1 000 exercices réussis', got: (c) => c.agg.ok >= 1000, prog: (c) => [c.agg.ok, 1000] },
  { id: 'combo10', icon: '⚡', title: 'Dix d’affilée', desc: '10 réussites du premier coup à la suite', got: (c) => c.agg.combo >= 10, prog: (c) => [c.agg.combo, 10] },
  { id: 'combo25', icon: '🌟', title: 'Intouchable', desc: '25 réussites du premier coup à la suite', got: (c) => c.agg.combo >= 25, prog: (c) => [c.agg.combo, 25] },
  { id: 'etape1', icon: '🪜', title: 'Première marche', desc: 'Valider une étape du parcours', got: (c) => c.steps >= 1 },
  { id: 'etapes8', icon: '🧗', title: 'À mi-chemin', desc: 'Valider 8 étapes du parcours', got: (c) => c.steps >= 8, prog: (c) => [c.steps, 8] },
  { id: 'parcours', icon: '🏔️', title: 'Au sommet', desc: 'Valider tout le parcours', got: (c) => c.steps >= STEP_COUNT, prog: (c) => [c.steps, STEP_COUNT] },
  { id: 'envers3', icon: '⇄', title: 'Dans les deux sens', desc: 'Valider 3 étapes à l’envers', got: (c) => c.rev >= 3, prog: (c) => [c.rev, 3] },
  { id: 'cercle', icon: '🧭', title: 'Le tour du cercle', desc: 'Travailler les 24 tonalités', got: (c) => c.touched >= 24, prog: (c) => [c.touched, 24] },
  { id: 'majeures', icon: '🎼', title: 'Les 12 majeures', desc: 'Toutes les tonalités majeures « en progrès » ou mieux', got: (c) => c.majors >= 12, prog: (c) => [c.majors, 12] },
  { id: 'morceau1', icon: '🎧', title: 'Oreille ouverte', desc: 'Réussir un premier défi morceau', got: (c) => c.songs >= 1 },
  { id: 'video1', icon: '📺', title: 'Sur la vraie vidéo', desc: 'Réussir un défi morceau sur la vidéo', got: (c) => Object.values(c.ch).some((x) => x.video) },
  { id: 'morceaux10', icon: '💿', title: 'Dix morceaux', desc: 'Réussir 10 défis morceaux', got: (c) => c.songs >= 10, prog: (c) => [c.songs, 10] },
  { id: 'niveau1', icon: '🥉', title: 'Les tubes à 4 accords', desc: 'Tous les défis morceaux du niveau 1', got: (c) => c.level1 },
  { id: 'defi7', icon: '🎲', title: 'Joueur', desc: 'Faire le défi du jour 7 fois', got: (c) => c.dailies >= 7, prog: (c) => [c.dailies, 7] },
  { id: 'releve', icon: '✍️', title: 'Premier relevé', desc: 'Relever 8 accords ou plus d’un morceau', got: (c) => c.transcribed },
];

/** Tout ce dont les badges ont besoin, calculé une fois. */
export function badgeContext({ stats, history = [], path = {}, challenges = {}, songs = [], goal = 100 }) {
  const agg = aggregate(stats);
  const days = playedDays(history, agg);
  return {
    agg, days, ch: challenges,
    weeks: goodWeeks(days),
    run: bestRun(days),
    goalDays: Object.values(agg.days).filter((d) => d.xp >= goal).length,
    steps: validated(path),
    rev: reversed(path),
    touched: touched(agg.keys),
    majors: majorsSolid(agg.keys),
    songs: songsDone(challenges),
    level1: SONGS.filter((s) => s.level === 1).every((s) => challenges[s.id]?.synth || challenges[s.id]?.video),
    dailies: Object.values(agg.days).filter((d) => d.daily).length,
    transcribed: songs.some((s) => !s.example && (s.sections || []).reduce((n, x) => n + x.chords.length, 0) >= 8),
  };
}

export const earnedBadges = (ctx) => BADGES.filter((b) => b.got(ctx)).map((b) => b.id);

// ───────────────────────── défi du jour

function hash(str) {
  let h = 2166136261;
  for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/**
 * Le défi du jour : 5 exercices d'une étape déjà ouverte, souvent à l'envers, points doublés.
 * Le même toute la journée (tiré à partir de la date), différent le lendemain.
 */
export function dailyChallenge(day, path = {}) {
  const open = STEPS.filter((s) => s.kind !== 'drills' && path[s.id]);
  const pool = open.length >= 2 ? open : STEPS.filter((s) => s.kind !== 'drills').slice(0, 4);
  const h = hash(day);
  const step = pool[h % pool.length];
  const inv = canReverse(step) && (h >> 8) % 2 === 1;
  return { id: step.id, inv, rounds: 5, daily: true };
}
