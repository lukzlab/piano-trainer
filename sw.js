// L'ancienne version de Piano Lab installait un service worker (copie hors ligne).
// La nouvelle n'en a pas besoin : ce fichier le remplace, vide ses caches et se retire.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) await caches.delete(k);
    await self.registration.unregister();
  })());
});
