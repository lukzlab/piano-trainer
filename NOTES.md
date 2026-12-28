# Piano Lab — aide-mémoire

## L'idée

Étudier un morceau à partir de sa vidéo YouTube : on joue sur le clavier MIDI ce qu'on entend,
l'appli nomme l'accord, le situe dans la tonalité (degré, fonction) et le range dans la grille,
calé sur la vidéo. Au fil des morceaux, les formes qui reviennent apparaissent dans la bibliothèque.

## Les fichiers

| Fichier | Rôle |
|---|---|
| `index.html` | la page (vide : tout est construit par `js/app.js`) |
| `css/app.css` | l'apparence |
| `js/app.js` | les écrans : bibliothèque et étude d'un morceau |
| `js/theory.js` | la théorie : nommer un accord, l'écrire juste, son degré, deviner la tonalité |
| `js/wheel.js` | la boussole (cercle des quintes) |
| `js/midi.js` | le clavier MIDI (notes tenues, pédales) |
| `js/youtube.js` | le lecteur vidéo (vitesse, boucle A–B) |
| `js/store.js` | la sauvegarde dans le navigateur + fichier de sauvegarde |
| `js/audio.js` | le petit son pour écouter un accord |
| `tests/` | les vérifications de la théorie |

## Tester sur le PC

- Lancer : **Go Live** en bas à droite de VS Code (Live Server), puis ouvrir `http://127.0.0.1:5500`.
- Sans clavier MIDI : cliquer les touches du clavier en bas de l'écran ou les cases du cercle.
- Vérifier la théorie : `npm test` (il faut Node).

## Publier

```bash
git add -A
git commit -m "ce que tu as changé"
git push
```

- Branche `master` : la version en ligne sur https://piano-trainer-dun.vercel.app
- Branche `v2` : la nouvelle version ; Vercel lui donne une adresse d'aperçu à chaque envoi.

## Sur la tablette

- Ouvrir l'adresse dans **Chrome**, menu ⋮ → « Ajouter à l'écran d'accueil » : l'appli s'ouvre alors en plein écran.
- Clavier MIDI : le brancher en USB (adaptateur USB-C/OTG), puis accepter la demande d'accès MIDI.
- Les morceaux sont gardés dans le navigateur de la tablette : penser à « Sauvegarder » de temps en temps
  (un fichier qu'on peut « Restaurer » sur un autre appareil).
