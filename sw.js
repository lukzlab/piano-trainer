// Service worker de Piano Lab : il rend l'appli installable sur la tablette
// (icône sur l'écran d'accueil, plein écran, « Partager → Piano Lab » depuis YouTube).
// Il ne garde rien en cache : chaque ouverture charge la dernière version en ligne.
// Il efface aussi les copies hors ligne laissées par l'ancienne version de Piano Lab.

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const old = await caches.keys();
    await Promise.all(old.map((k) => caches.delete(k)));
    await self.clients.claim();
    // L'ancienne version servait ses pages depuis son cache : on recharge une fois pour afficher la nouvelle.
    if (old.length) for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url);
  })());
});

// Toujours le réseau : rien n'est mis de côté.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  // seulement les fichiers du site : YouTube, polices et vignettes passent sans lui
  if (new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(fetch(e.request));
});
