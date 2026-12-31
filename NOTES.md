# Piano Lab — aide-mémoire

## L'idée

Étudier un morceau à partir de sa vidéo YouTube : on joue sur le clavier MIDI ce qu'on entend,
l'appli nomme l'accord, le situe dans la tonalité (degré, fonction) et le range dans la grille,
calé sur la vidéo. Au fil des morceaux, les formes qui reviennent apparaissent dans la bibliothèque.

Sous la grille, les **paliers** la jazzifient pas à pas, sans toucher à la grille relevée :
Telle quelle → 7e (septièmes) → 9e (couleurs : 9e, 6/9, 13e) → ii–V (dominantes ajoutées) →
Triton (substitutions tritoniques). Toucher un accord l'explique, le fait entendre et allume
ses touches (main gauche en bleu, main droite en cuivre). Le jouer juste affiche ✓.

## Les fichiers

| Fichier | Rôle |
|---|---|
| `index.html` | la page (vide : tout est construit par `js/app.js`) |
| `css/app.css` | l'apparence |
| `js/app.js` | les écrans : bibliothèque et étude d'un morceau |
| `js/theory.js` | la théorie : nommer un accord, l'écrire juste, son degré, deviner la tonalité |
| `js/jazz.js` | les paliers de jazzification, les voicings liés, « as-tu joué le bon accord ? » |
| `js/examples.js` | les grilles d'exemple de la bibliothèque |
| `js/wheel.js` | la boussole (cercle des quintes) |
| `js/midi.js` | le clavier MIDI (notes tenues, pédales) |
| `js/youtube.js` | le lecteur vidéo (vitesse, boucle A–B) |
| `js/store.js` | la sauvegarde dans le navigateur + fichier de sauvegarde |
| `js/audio.js` | le petit son pour écouter un accord |
| `tests/` | les vérifications de la théorie et des paliers |
| `vercel.json` | les règles de sécurité servies avec chaque page (ce qui peut se charger) |
| `sw.js` | rend l'appli installable (plein écran, Partager → Piano Lab) ; ne met rien en cache et efface les copies hors ligne de l'ancienne version |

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

## Sécurité

- Un seul relais serveur : `api/search.js` (recherche YouTube). La clé `YOUTUBE_API_KEY` reste sur Vercel,
  le relais n'accepte que les appels venant du site lui-même, limite la requête à 100 caractères
  et met chaque recherche en cache 24 h. L'API YouTube Data est gratuite : 10 000 unités par jour,
  une recherche en coûte 100, soit environ 100 recherches nouvelles par jour ; au-delà, elle s'arrête
  jusqu'au lendemain sans rien facturer, et l'appli propose « Chercher sur YouTube ».
- Sans la clé (ou quota atteint), tout le reste fonctionne : lien collé ou partage depuis YouTube.
- Les règles de `vercel.json` n'autorisent que le site lui-même, YouTube et les polices Google.
  Si on ajoute un service externe un jour, il faudra l'y ajouter.

## Sur la tablette

- Ouvrir l'adresse dans **Chrome**, menu ⋮ → « Installer l'application » (ou « Ajouter à l'écran d'accueil ») : l'appli s'ouvre alors en plein écran.
- Une fois installée, Piano Lab apparaît dans le menu **Partager** de l'appli YouTube (`share_target` du manifeste) :
  la vidéo partagée ouvre directement sa fiche, ou la reprend si elle y est déjà.
- Clavier MIDI : le brancher en USB (adaptateur USB-C/OTG), puis accepter la demande d'accès MIDI.
- Les morceaux sont gardés dans le navigateur de la tablette : penser à « Sauvegarder » de temps en temps
  (un fichier qu'on peut « Restaurer » sur un autre appareil).

## S'exercer, gamme, exploration (retours du premier essai sur tablette)

- **Pédales** : par défaut, la pédale gauche (CC 67) et celle du milieu (CC 66) ajoutent l'accord ;
  le bouton « Ajout : … » de la bibliothèque change ce choix (anciens réglages convertis).
- **🎯 S'exercer** vise le premier accord du morceau ; chaque accord juste passe au suivant
  (section suivante comprise). Un accord doit être *rejoué* après avoir été visé : deux accords
  identiques de suite demandent deux frappes (`state.plays` / `state.armedAt`).
- **Carte Gamme** : `T.guessScales` classe majeur, mineur naturel et mineur harmonique (seulement si
  la sensible est jouée) d'après les 48 dernières notes ; les notes graves pèsent pour la tonique.
  La boussole se cale sur la gamme trouvée, le clavier la montre par des pastilles.
- **Partir de zéro** : morceau `free`, sans vidéo. Sans vidéo, la boussole prend la grande zone
  et « Associer une vidéo » ouvre la recherche en panneau.

## Séance du jour (`js/drills.js`, écran `#/seance`)

Trois défis, joués au clavier MIDI (ou à l'écran), validés comme « S'exercer » :
- **Résous la tension** (5 tours) : une dominante (V7, V7 sans fondamentale, V7♭9 sans
  fondamentale, V7 tierce à la basse) dans une tonalité au hasard ; jouer la tonique.
  « En douceur » si chaque note (sauf la basse) est à un ton au plus d'une note de la dominante.
- **Le tour des 12** (2 tours) : une suite de référence ou d'un de tes morceaux, une case plus
  loin sur le cercle des quintes à chaque tour ; la position est gardée par suite (`settings.drills`).
- **Degré mystère** (5 tours) : cadence pour poser la tonalité, puis un accord diatonique à rejouer.

Pédale : réécouter, puis « suivant » une fois réussi. Indice = touches allumées (moins « du
premier coup »). Suivi dans `history` : `{day, full, drills}`, série de jours, 14 derniers jours.

## Parcours progressif (js/path.js)

- 14 étapes (dont 3 gammes majeures, 5 relative/homonyme, 6 transposer une mélodie, 8 « Des suites en degrés » : une suite donnée en chiffres romains, puis la même dans une autre tonalité), chacune = une mini-leçon (affichée la première fois, puis bouton « Leçon ») + des exercices sur une seule idée :
  1 triades, 2 majeur/mineur à l'oreille, 3 gammes mineures (naturelle, harmonique), 4 degrés en majeur,
  5 I/IV/V à l'oreille, 6 I/IV/V/vi, 7 accords de 7e, 8 degrés en mineur, 9 enchaîner sans sauter, 10 les trois défis.
- Validée à 80 % du premier coup sans indice (`isPass`). Toutes les étapes restent ouvertes ; la séance du jour =
  une révision de 4 exercices d'une étape validée + l'étape en cours (`sessionPlan`).
- Les tonalités s'élargissent avec la pratique, dans l'ordre du cercle (`poolSize` : 3, 5, 7… selon le nombre de séances).
- Progrès dans `data.path` (inclus dans Sauvegarder / Restaurer, fusionné au meilleur des deux).
- « ⇄ à l’envers » (accords, gammes, degrés, suites) : l’appli joue et allume les notes, il choisit la réponse. Progrès sous `<id>~inv` ; la révision de la séance du jour se fait souvent à l’envers.
- Chaque écran affiche la consigne en toutes lettres ; « Voir la réponse » remplace « Passer ».

## Défis morceaux (js/challenges.js)

- 19 boucles connues sur 3 niveaux (I/IV/V/vi ; tonalité à trouver ; 7e et emprunts), une mesure par accord.
- 🎹 au synthé : la boucle tourne jusqu'à ce qu'il trouve ; tonalité affichée seulement au niveau 1.
- ▶ vidéo : il choisit une version (recherche intégrée, gardée dans `settings.challengeVideos`) ; le premier
  accord juste règle la tonalité de la version (`offsetFromFirst`), donc une reprise transposée marche aussi.
- Accord accepté s'il a la bonne fondamentale et la bonne couleur (Am7 vaut Am) ; les accords de 7e sont exigés tels quels.
- Indices : tonalité → degré → nom → touches. Réussite : grille avec degrés, « Ajouter à mes morceaux ».
- Réussites dans `data.challenges` (sauvegarde incluse).

## Accueil en onglets et mémo (audit du 29/12/2026)

- Accueil : 4 onglets (Aujourd'hui, Parcours, Défis morceaux, Mes morceaux), onglet retenu dans `settings.tab`.
  « Aujourd'hui » = une seule action principale (la séance) + 3 cartes (parcours, défi suivant, reprendre).
- Réglages (notation, pédale, sauvegarde) derrière ⚙. Mémo (js/memo.js, route `#/memo`) : fiches de théorie
  calculées + leçons du parcours, recherche sans accents ; volontairement discret (bouton « 📖 Mémo »).
- Régularité : objectif de 4 jours sur 7 (`weekDays`) plutôt qu'une série qui casse au premier oubli.
- Consigne réduite à une ligne à partir du 3e exercice (toucher pour la relire).

## Oreille : mélodie et basse (déc. 2026)
- Étape 9 `melodie` (kind ear) : la tonalité est posée (accords), une note est jouée ; réponse au clavier ou par degré 1–7. Pool de degrés : 1-3-5, puis 1–5, puis tous. Après la réponse, la note retourne vers la tonique (`resolve`).
- Étape 12 `basse` (kind scale, sans avance auto) : une suite d'accords est jouée, on rejoue la basse dans l'ordre, à n'importe quelle octave. Renversements (basse ≠ fondamentale) à partir de la 2e séance. Indice 1 : la basse seule.
- Dans `makeRound`, la branche gammes mineures est réservée à `step.id === 'mineures'` : toute nouvelle étape de type scale doit avoir sa propre branche.

## Jeu et synchronisation (déc. 2026)
- `js/game.js` (pur, testé) : points (10 du premier coup, 4 sinon, bonus de série, ×2 au défi du jour, +50 étape validée, 30/15 défi morceau), niveaux (seuils 50·n·(n−1)), maîtrise des 24 tonalités (0–4), 22 badges calculés à partir des données (rien de stocké sauf `settings.seenBadges`, local), défi du jour tiré de la date.
- Compteurs rangés **par appareil** : `data.stats[deviceId] = {rev, days, keys, combo}`. Chaque appareil n'écrit que dans le sien ; la fusion garde le `rev` le plus haut → deux appareils s'additionnent sans double compte.
- `js/merge.js` : fusion de deux sauvegardes (import de fichier et synchro). Morceaux : le plus récent gagne ; suppressions gardées dans `data.deleted`. Parcours : le max. Réglages : ceux de l'appareil.
- `api/sync.js` + `js/sync.js` : code personnel de 16 caractères (généré sur l'appareil), stocké côté serveur sous `sha256(code)` dans Upstash Redis (offre gratuite). Synchro à l'ouverture, 8 s après un changement, en quittant l'appli. Sans stockage relié, l'API répond 503 et l'appli dit « pas encore activée ».
- **Pour activer** : Vercel → projet piano-trainer → Storage → Upstash for Redis (Free) → Connect to project ; Vercel ajoute `KV_REST_API_URL` et `KV_REST_API_TOKEN`, puis redéployer.
- Interface : onglet « Progrès » (niveau, anneau du jour, boussole de maîtrise, badges, appareils), anneau dans la séance du jour et dans la barre des exercices, « +points » qui s'envole, annonces avec petite fanfare (réglage « Sons de réussite »), bilan de séance avec points gagnés.

## Révisions ciblées et lien parcours → morceaux (déc. 2026)
- Chaque réponse d'une étape est comptée par exercice et tonalité : `stats[appareil].items["degres|11M"] = {ok, miss}` (avec `~inv` pour le sens inverse).
- `G.targetedReview(items, progress, étapeEnCours)` choisit l'exercice qui accroche le plus (hors étape en cours) et jusqu'à 3 tonalités → `{id, inv?, rounds: 5, review: true, focus: [keys]}`. La séance du jour la met à la place de la révision au hasard ; bouton « 🎯 Révision ciblée » dans Progrès.
- `focus` passe par `startStep(..., focus)` → `ctx.focus` → `pool()` ne tire que ces tonalités (au moins 2, pour les exercices qui changent de tonalité).
- `G.songStep(song)` : l'étape après laquelle un morceau est jouable (I-IV-V → fonctions ; + vi/ii/iii → quatre ; basse renversée → basse ; 7e → septiemes ; mineur → mineur ; hors gamme → defis ; on garde la plus avancée). Affiché sous chaque étape du parcours, dans le bilan quand l'étape est validée, en tag dans Défis morceaux, et l'accueil propose `G.nextSong()`.

## Analyses des morceaux et chrono (déc. 2026)
- `C.ANALYSES[id]` : 1 à 2 phrases par défi morceau, écrites **en degrés** (restent justes sur une vidéo transposée). Affichées (« Pourquoi ça marche ») quand le morceau est trouvé ou la grille montrée.
- Chrono : plan `{id, chrono: 60}` sur les étapes de type chord/degree déjà ouvertes (bouton « ⏱ chrono » du parcours). Rounds illimités, passage auto en 350 ms (même après une erreur), arrêt à 0 s ; ne compte pas pour valider l'étape. Records dans `data.chrono[étape]` (fusion : le max), badge « Réflexe » à 15.

## Défis morceaux : la vidéo d'abord, la tonalité avant les accords (29/12/2026)
- Le mode vidéo est le mode principal (▶ vidéo en premier, puces du parcours, accueil, bilan) ; le synthé reste en secours. En cours de défi : « 🎹 Au synthé » / « ▶ Sur la vidéo » sans perdre ce qui est trouvé.
- Étape 1 : trouver la maison. Une note seule (tonique ou celle du relatif) donne un retour positif ; l'accord de la tonique, ou celui du relatif (même gamme), valide. Mauvaise couleur ou autre tonalité : message après 450 ms, compté comme essai. Sur la vidéo, un accord majeur ou mineur qui n'est pas la tonalité d'origine est pris comme la maison de sa version : le défi est transposé d'office (seuls les degrés comptent), sans compter d'essai ; « ↺ Tonalité » pour revenir en arrière.
- La tonalité n'est plus jamais donnée d'office (ni au synthé niveau 1, ni sur la boussole). Indices de l'étape 1 : écouter la fin de la boucle, puis la tonique, puis la tonalité. Indices des accords : degré, nom, touches.
- Logique : `keyAnswer`, `relativeOf` dans js/challenges.js, testés.
- Rien n'est validé tout seul (demande de l'utilisateur) : un accord majeur ou mineur tenu devient une proposition, bouton « ✓ La maison : X » ; le verdict (ou la transposition, sur la vidéo) n'arrive qu'à la validation (`homeOf`, `judgeHome`). Plus de message immédiat sur une note seule (ça dévoilait la tonique).
- Jauge : après 6 notes jouées, part des 8 dernières dans la gamme (`scaleFit`), rouge < 60 %, orange, vert ≥ 85 %. Sur la vidéo elle suit la version d'origine.

## « Où vit cette note ? » et échauffement du motif (29/12/2026)
- Boussole de l'écran d'étude : bouton « 🔍 Où vit cette note ? » (réglage `settings.where`). Les notes posées (gardées après lâcher, `state.whereNotes`) allument les tonalités majeures qui les contiennent, et leurs relatives (`T.keysContaining`) : une note = arc de 7 cases, un accord majeur = 3. Pas dans les exercices ni les défis (ça donnerait la réponse).
- Échauffement : `P.MOTIF` (id 'motif', kind 'degree', hors parcours, n: 0), 4 exercices en tête de chaque séance dès que l'étape « triades » est validée ; 35 % en mineur. Leçon la première fois, avec le motif Maj min min Maj Maj min dim. Le motif reste écrit dans la consigne.
- Vidéo des défis : bouton « 🧭 Boussole » (la roue par-dessus la vidéo, qui continue de jouer).

## Défis : parties, outils vidéo, tonalité sur la roue, frise (31/12)
- SONGS.parts : [[nom, grille]] ; makeChallenge renvoie parts [{name, from, to, barFrom, barTo}], chaque accord porte `part`. Basse écrite (A/C#) exigée par same().
- Défi vidéo : barre sous la vidéo (5 s, ×0,5/×0,75/×1, A, B, Boucle) ; repères de parties dans settings.challengeMarks["song:video"][partie] (📍, ▶ temps, ⟳ en boucle).
- Phase tonalité : toucher une case de la boussole = candidat. Puce de tonalité : vert attendue, orange transposée (vidéo), rouge refusée (synthé).
- Frise « Les 7 accords de la gamme » (settings.strip, affichée par défaut) : degré joué allumé, degrés trouvés soulignés, clic = écouter.
- Gammes : plus de passage par appui long (pédale ou Suivant). Jauge : notes différentes d'affilée sur 7.

## Clavier MIDI de JB : notes fantômes (31/12)
- Le clavier arrangeur envoie plusieurs canaux sur sa prise USB-MIDI (une couche une octave plus haut, parfois une autre note) : c'étaient les « octaves fantômes ». `js/midi.js` n'écoute plus que la source (entrée + canal) qui reçoit le plus de notes ; le clavier à l'écran s'y ajoute.
- Réglages → « 🎹 Diagnostic MIDI » montre les canaux reçus et les derniers messages.
- Garde-fous restés en place : octaves doublées ignorées dans « sans sauter », accord rejugé quand une note est relâchée dans les défis, notes reçues affichées dans le message d'erreur.
