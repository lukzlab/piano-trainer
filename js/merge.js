// Fusionne deux sauvegardes de Piano Lab (fichier restauré, ou autre appareil synchronisé).
// Règle générale : on ne perd jamais un progrès, et un morceau supprimé ne revient pas.

const newer = (a, b) => String(a.updated || a.created || '') >= String(b.updated || b.created || '');

/** Ajoute `other` dans `data` (modifié sur place). Les réglages de cet appareil restent les siens. */
export function mergeData(data, other) {
  if (!other || typeof other !== 'object') return data;

  // Morceaux supprimés : on garde la trace pour qu'ils ne reviennent pas par un autre appareil.
  const deleted = (data.deleted ||= {});
  for (const [id, at] of Object.entries(other.deleted || {})) if (!deleted[id] || deleted[id] < at) deleted[id] = at;

  // Morceaux : la version modifiée le plus récemment gagne.
  const byId = new Map((data.songs || []).map((s) => [s.id, s]));
  for (const s of other.songs || []) {
    const cur = byId.get(s.id);
    if (!cur || !newer(cur, s)) byId.set(s.id, s);
  }
  data.songs = [...byId.values()]
    .filter((s) => !deleted[s.id])
    .sort((a, b) => String(b.created || '').localeCompare(String(a.created || '')));

  // Séances : un jour présent des deux côtés réunit ses exercices.
  const hist = (data.history ||= []);
  for (const h of other.history || []) {
    const cur = hist.find((x) => x.day === h.day);
    if (!cur) hist.push(JSON.parse(JSON.stringify(h)));
    else { cur.drills = { ...h.drills, ...cur.drills }; cur.full = cur.full || h.full; }
  }
  hist.sort((a, b) => a.day.localeCompare(b.day));

  // Défis morceaux : réussi d'un côté = réussi.
  const ch = (data.challenges ||= {});
  for (const [id, e] of Object.entries(other.challenges || {})) ch[id] = { ...e, ...ch[id], synth: !!(e.synth || ch[id]?.synth), video: !!(e.video || ch[id]?.video) };

  // Parcours : le plus avancé des deux, et validé si l'un l'a validé.
  const path = (data.path ||= {});
  for (const [id, e] of Object.entries(other.path || {})) {
    const cur = path[id];
    path[id] = {
      sessions: Math.max(cur?.sessions || 0, e.sessions || 0),
      best: Math.max(cur?.best || 0, e.best || 0),
      validated: !!(cur?.validated || e.validated),
    };
  }

  // Chronos : le meilleur record des deux.
  const cr = (data.chrono ||= {});
  for (const [id, n] of Object.entries(other.chrono || {})) cr[id] = Math.max(cr[id] || 0, n || 0);

  // Compteurs du jeu : chaque appareil a les siens ; on garde la version la plus récente de chacun.
  const stats = (data.stats ||= {});
  for (const [dev, st] of Object.entries(other.stats || {})) {
    if (!stats[dev] || (st.rev || 0) > (stats[dev].rev || 0)) stats[dev] = JSON.parse(JSON.stringify(st));
  }

  // Avancement du « tour des 12 » : le plus loin des deux.
  const od = other.settings?.drills;
  if (od) {
    const sd = ((data.settings ||= {}).drills ||= { tour: 0, steps: {} });
    sd.tour = Math.max(sd.tour || 0, od.tour || 0);
    for (const [id, n] of Object.entries(od.steps || {})) sd.steps[id] = Math.max(sd.steps[id] || 0, n);
  }
  return data;
}

/** Ce qui part sur le serveur : tout sauf les réglages propres à cet appareil. */
export function forSync(data) {
  const { settings, ...rest } = data;
  return { ...rest, settings: { drills: settings?.drills } };
}
