// Le parcours : des étapes courtes, de l'accord de base aux défis de la séance.
// Chaque étape = une mini-leçon + des exercices au clavier sur une seule idée.
// Logique seule (tirage, vérification), sans navigateur : testée avec `node --test tests/`.
import { pc, chordName, toneNames, spell, keyName, QUALITIES, guessKeys, chordPcs } from './theory.js';
import { voice, voiceAll, matches } from './jazz.js';

// Tonalités dans l'ordre du cercle : les plus simples d'abord, le cercle s'agrandit avec la pratique.
const MAJOR_ORDER = [0, 7, 5, 2, 10, 9, 3, 4, 8, 11, 1, 6];
const MINOR_ORDER = [9, 4, 2, 11, 7, 0, 5, 6, 10, 1, 3]; // sans Sol♯ mineur (F𝄪 dans la gamme harmonique)
export const poolSize = (sessions) => Math.min(12, 3 + 2 * (sessions || 0));
/**
 * Les tonalités tirées pour un exercice : le début du cercle, qui s'agrandit avec les séances.
 * En révision ciblée (ctx.focus), seulement les tonalités où il se trompe (au moins deux, pour les
 * exercices qui changent de tonalité en cours de route).
 */
const pool = (order, sessions, ctx = null) => {
  const mode = order === MINOR_ORDER ? 'minor' : 'major';
  const f = (ctx?.focus || []).filter((k) => k.mode === mode && order.includes(k.tonic)).map((k) => k.tonic);
  if (!f.length) return order.slice(0, poolSize(sessions));
  return f.length >= 2 ? f : [...f, order.find((t) => !f.includes(t))];
};

const pick = (arr, rng) => arr[Math.floor(rng() * arr.length)];
const chord = (root, quality, bass = root) => ({ root: pc(root), quality, bass: pc(bass) });
const ownKey = (ch) => ({ tonic: ch.root, mode: ['m', 'm7', 'm6', 'mM7', 'm9'].includes(ch.quality) ? 'minor' : 'major' });
const notesOf = (ch, key, fr) => [...toneNames(ch, key, fr).values()].join(' – ');

const MAJOR_DEGREES = [
  { off: 0, q: 'maj', roman: 'I' }, { off: 2, q: 'm', roman: 'ii' }, { off: 4, q: 'm', roman: 'iii' },
  { off: 5, q: 'maj', roman: 'IV' }, { off: 7, q: 'maj', roman: 'V' }, { off: 9, q: 'm', roman: 'vi' }, { off: 11, q: 'dim', roman: 'vii°' },
];
const MINOR_DEGREES = [
  { off: 0, q: 'm', roman: 'i' }, { off: 5, q: 'm', roman: 'iv' }, { off: 7, q: 'maj', roman: 'V' }, { off: 7, q: '7', roman: 'V7' },
  { off: 8, q: 'maj', roman: '♭VI' }, { off: 10, q: 'maj', roman: '♭VII' }, { off: 3, q: 'maj', roman: '♭III' },
];
const FUNCS = {
  fonctions: [{ off: 0, q: 'maj', id: 'I', label: 'I · la maison' }, { off: 5, q: 'maj', id: 'IV', label: 'IV · le départ' }, { off: 7, q: 'maj', id: 'V', label: 'V · la tension' }],
  quatre: [{ off: 0, q: 'maj', id: 'I', label: 'I' }, { off: 5, q: 'maj', id: 'IV', label: 'IV' }, { off: 7, q: 'maj', id: 'V', label: 'V' }, { off: 9, q: 'm', id: 'vi', label: 'vi' }],
};
// Suites à jouer en degrés seulement (décalage depuis la tonique, qualité, chiffre romain).
const DEG = Object.fromEntries(MAJOR_DEGREES.map((d) => [d.roman, d]));
const DEGREE_SUITES = [
  ['I', 'IV', 'V'], ['V', 'vi', 'IV'], ['I', 'V', 'vi', 'IV'], ['vi', 'IV', 'I', 'V'], ['ii', 'V', 'I'],
  ['I', 'vi', 'IV', 'V'], ['IV', 'V', 'I'], ['I', 'iii', 'IV'], ['I', 'IV', 'vi', 'V'], ['ii', 'IV', 'V', 'I'],
];

const CHAINS = [
  { mode: 'major', title: 'I – IV – V – I', chords: [[0, 'maj'], [5, 'maj'], [7, 'maj'], [0, 'maj']] },
  { mode: 'major', title: 'I – vi – IV – V', chords: [[0, 'maj'], [9, 'm'], [5, 'maj'], [7, 'maj']] },
  { mode: 'major', title: 'I – V – vi – IV', chords: [[0, 'maj'], [7, 'maj'], [9, 'm'], [5, 'maj']] },
  { mode: 'minor', title: 'i – iv – V – i', chords: [[0, 'm'], [5, 'm'], [7, 'maj'], [0, 'm']] },
  { mode: 'major', title: 'ii7 – V7 – Imaj7', chords: [[2, 'm7'], [7, '7'], [0, 'M7']] },
];

export const STEPS = [
  {
    id: 'triades', n: 1, kind: 'chord', rounds: 10, title: 'Accords majeurs et mineurs',
    goal: 'Les trouver sans réfléchir, dans toutes les tonalités.',
    task: 'L’appli affiche le nom d’un accord. Joue ses trois notes ensemble, dans l’ordre que tu veux.',
    lesson: [
      'Un accord de base, c’est trois notes : la <b>fondamentale</b>, la <b>tierce</b> et la <b>quinte</b>.',
      '<b>Majeur</b> : 4 demi-tons, puis 3. Do – Mi – Sol.',
      '<b>Mineur</b> : 3 demi-tons, puis 4. Do – Mi♭ – Sol. Seule la note du milieu descend d’un demi-ton.',
    ],
    example: () => [chord(0, 'maj'), chord(0, 'm')],
  },
  {
    id: 'oreille', n: 2, kind: 'ear', rounds: 10, title: 'Majeur ou mineur, à l’oreille',
    goal: 'Entendre la couleur d’un accord sans le voir.',
    task: 'Écoute l’accord (note par note, puis plaqué), puis touche « Majeur » ou « Mineur ». Tu peux aussi le retrouver au clavier.',
    lesson: [
      'Entre un accord majeur et mineur, une seule note change : la tierce. Pourtant l’effet est très différent.',
      '<b>Majeur</b> : ouvert, lumineux, stable.',
      '<b>Mineur</b> : plus sombre, plus intime, un peu mélancolique.',
      'Écoute l’exemple : Do majeur, puis Do mineur.',
    ],
    example: () => [chord(0, 'maj'), chord(0, 'm')],
  },
  {
    id: 'majeures', n: 3, kind: 'scale', rounds: 6, title: 'Les gammes majeures, en automatique',
    goal: 'Jouer toutes les gammes majeures sans avoir à les reconstruire.',
    task: 'Joue la gamme majeure demandée en montant, note par note, de la tonique jusqu’à la tonique suivante (8 notes). Les noms se dévoilent au fur et à mesure.',
    lesson: [
      'Toutes les gammes majeures ont la même forme : <b>ton, ton, demi-ton, ton, ton, ton, demi-ton</b>.',
      'Pour les retenir par cœur, suis le cercle : chaque gamme a <b>un dièse de plus</b> en tournant vers la droite (Do, Sol, Ré, La, Mi…), <b>un bémol de plus</b> vers la gauche (Fa, Si♭, Mi♭, La♭…).',
      'Le nouveau dièse est toujours la 7e note (Fa♯ en Sol). Le nouveau bémol est toujours la 4e note (Si♭ en Fa).',
    ],
    example: () => ({ scale: { tonic: 7, offs: [0, 2, 4, 5, 7, 9, 11, 12] } }),
  },
  {
    id: 'mineures', n: 4, kind: 'scale', rounds: 6, title: 'Les gammes mineures',
    goal: 'Jouer la gamme mineure naturelle et harmonique depuis n’importe quelle note.',
    task: 'Joue la gamme demandée en montant, note par note, de la tonique jusqu’à la tonique suivante (8 notes).',
    lesson: [
      'Chaque gamme majeure a une <b>sœur mineure</b> avec exactement les mêmes notes. Elle commence sur la 6e note : La mineur, ce sont les notes de Do majeur, jouées de La à La. C’est la <b>mineure naturelle</b>.',
      'Dans la <b>mineure harmonique</b>, on monte la 7e note d’un demi-ton : en La mineur, Sol devient Sol♯.',
      'Cette note collée à la tonique crée l’attente qu’on a trouvée dans Bruno (le Si naturel en Do mineur).',
    ],
    example: () => ({ scale: { tonic: 9, offs: [0, 2, 3, 5, 7, 8, 10, 12, 0, 2, 3, 5, 7, 8, 11, 12] } }),
  },
  {
    id: 'relatives', n: 5, kind: 'scale', rounds: 8, title: 'Relative et homonyme : passer de majeur à mineur',
    goal: 'Passer en un réflexe d’une gamme à sa sœur : la relative (mêmes notes) ou l’homonyme (même tonique).',
    task: 'L’appli donne une gamme et demande sa relative ou son homonyme. Trouve laquelle c’est et joue-la en montant (8 notes). La gamme mineure est la naturelle.',
    lesson: [
      '<b>Relative</b> : mêmes notes, autre point de départ. La relative mineure commence <b>3 demi-tons sous</b> la tonique majeure (Do majeur → La mineur). Dans l’autre sens, 3 demi-tons au-dessus (Mi mineur → Sol majeur).',
      '<b>Homonyme</b> : même tonique, autre couleur. Do majeur → Do mineur : la 3e, la 6e et la 7e descendent d’un demi-ton (Mi♭, La♭, Si♭).',
      'Sur la boussole, la relative est juste à l’intérieur de la majeure (Do et Lam sont voisins).',
    ],
    example: () => ({ scale: { tonic: 0, offs: [0, 2, 4, 5, 7, 9, 11, 12, -3, -1, 0, 2, 4, 5, 7, 9] } }),
  },
  {
    id: 'transposer', n: 6, kind: 'scale', rounds: 8, title: 'Transposer une mélodie',
    goal: 'Rejouer une petite mélodie dans une autre tonalité, en pensant en degrés de la gamme.',
    task: 'L’appli joue une courte mélodie dans une tonalité (ses notes s’allument). Rejoue-la, note par note, dans la tonalité demandée.',
    lesson: [
      '<b>Transposer</b>, c’est rejouer la même chose plus haut ou plus bas : les écarts entre les notes restent identiques.',
      'Le plus sûr : penser en <b>degrés</b>. Do – Mi – Sol en Do majeur, c’est 1 – 3 – 5. En Ré majeur, 1 – 3 – 5 donne Ré – Fa♯ – La.',
      'C’est exactement ce que tu fais quand tu reprends un morceau dans une tonalité plus confortable.',
    ],
    example: () => ({ scale: { tonic: 0, offs: [0, 2, 4, 7, 4, 0, 2, 4, 2, 4, 6, 9, 6, 2] } }),
  },
  {
    id: 'degres', n: 7, kind: 'degree', rounds: 10, title: 'Les accords d’une gamme majeure',
    goal: 'Savoir quel accord se cache derrière chaque chiffre romain, dans chaque tonalité.',
    task: 'L’appli donne une tonalité et un chiffre romain. Joue l’accord correspondant : construis-le avec les notes de la gamme.',
    lesson: [
      'Sur chaque note de la gamme, on empile des notes de la gamme (une sur deux). On obtient toujours la même série : <b>I ii iii IV V vi vii°</b>.',
      'Majuscule = accord majeur, minuscule = mineur, ° = diminué. En Do : C, Dm, Em, F, G, Am, B°.',
      'C’est ce qui permet de transposer : « I – V – vi – IV » reste vrai dans toutes les tonalités. Sur la boussole, ces accords sont dans la zone éclairée.',
    ],
    example: () => MAJOR_DEGREES.slice(0, 6).map((d) => chord(d.off, d.q)),
  },
  {
    id: 'suites', n: 8, kind: 'degseq', rounds: 6, title: 'Des suites en degrés',
    goal: 'Jouer une suite d’accords donnée en chiffres romains, dans une tonalité, puis dans une autre.',
    task: 'L’appli donne une tonalité et une suite de degrés (par exemple V – vi – IV). Joue les accords dans l’ordre. Ensuite, la même suite revient dans une autre tonalité.',
    lesson: [
      'Les musiciens retiennent les morceaux en degrés : « I – V – vi – IV » plutôt que « C – G – Am – F ». C’est ce qui permet de rejouer un morceau dans n’importe quelle tonalité.',
      'Méthode : trouve la tonique, compte les notes de la gamme jusqu’au degré, et rappelle-toi la couleur : <b>I, IV, V majeurs</b> ; <b>ii, iii, vi mineurs</b> ; vii° diminué.',
      'Exemple en Do : V – vi – IV = G – Am – F. En Ré : A – Bm – G.',
    ],
    example: () => [chord(7, 'maj'), chord(9, 'm'), chord(5, 'maj')],
  },
  {
    id: 'melodie', n: 9, kind: 'ear', rounds: 10, title: 'Les notes de la mélodie, en degrés',
    goal: 'Entendre le rôle d’une note dans la tonalité : la base pour retrouver une mélodie et improviser.',
    task: 'L’appli pose la tonalité (accords), puis joue une note. Retrouve-la au clavier, ou touche son degré (1 = la tonique). Après la réponse, la note retourne vers la tonique.',
    lesson: [
      'Une note n’a pas de « couleur » seule : c’est sa place dans la tonalité qui compte. Le <b>1</b> (la tonique) sonne posé, le <b>5</b> stable mais ouvert, le <b>3</b> donne la couleur majeure, le <b>7</b> tire fort vers le 1, le <b>4</b> veut descendre sur le 3.',
      'Méthode : garde la tonique dans l’oreille (chante-la intérieurement), puis demande-toi si la note est proche, au-dessus ou en dessous.',
      'On commence avec 1, 3 et 5. Les autres degrés arrivent au fil des séances.',
    ],
    example: () => ({ scale: { tonic: 0, offs: [0, 4, 7, 4, 0, 11, 12, 5, 4] } }),
  },
  {
    id: 'fonctions', n: 10, kind: 'ear', rounds: 10, title: 'Maison, départ, tension (I, IV, V)',
    goal: 'Reconnaître à l’oreille le rôle des trois accords principaux.',
    task: 'L’appli joue l’accord de la tonalité (la maison), puis un accord mystère. Touche son rôle : I, IV ou V.',
    lesson: [
      'Trois accords font l’essentiel de la musique populaire.',
      '<b>I, la maison</b> : posé, on pourrait finir le morceau dessus.',
      '<b>IV, le départ</b> : ça s’ouvre, ça s’éloigne, sans urgence.',
      '<b>V, la tension</b> : ça attend, ça veut revenir sur I.',
      'Écoute l’exemple : I – IV – V – I.',
    ],
    example: () => [chord(0, 'maj'), chord(5, 'maj'), chord(7, 'maj'), chord(0, 'maj')],
  },
  {
    id: 'quatre', n: 11, kind: 'ear', rounds: 10, title: 'Les quatre accords de la pop (+ vi)',
    goal: 'Reconnaître I, IV, V et vi : de quoi relever des centaines de chansons.',
    task: 'L’appli joue la maison (I), puis un accord mystère. Touche son degré : I, IV, V ou vi.',
    lesson: [
      'Le <b>vi</b> est le cousin mineur de la maison : il partage deux notes avec le I, mais il sonne plus mélancolique.',
      'Avec I, IV, V et vi, on joue Let It Be, With or Without You, Someone Like You… souvent dans l’ordre I – V – vi – IV.',
    ],
    example: () => [chord(0, 'maj'), chord(7, 'maj'), chord(9, 'm'), chord(5, 'maj')],
  },
  {
    id: 'basse', n: 12, kind: 'scale', rounds: 6, title: 'Entendre la basse',
    goal: 'Retrouver la ligne de basse d’une suite d’accords : le premier pas pour relever un morceau.',
    task: 'L’appli joue une suite d’accords. Joue sa basse, note par note et dans l’ordre (la note la plus grave de chaque accord), à n’importe quelle hauteur.',
    lesson: [
      'Pour relever un morceau, on commence presque toujours par <b>la basse</b> : c’est la note la plus grave, souvent la fondamentale de l’accord.',
      'Une fois la basse trouvée, il reste seulement à savoir si l’accord est majeur ou mineur, et le plus souvent la gamme le dit déjà (I, IV, V majeurs ; ii, iii, vi mineurs).',
      'Plus loin, la basse peut être une autre note de l’accord (C/E : Do avec Mi à la basse) : elle descend alors souvent note par note.',
    ],
    example: () => [chord(0, 'maj'), chord(7, 'maj', 11), chord(9, 'm'), chord(5, 'maj')],
  },
  {
    id: 'septiemes', n: 13, kind: 'chord', rounds: 10, title: 'Les accords de 7e',
    goal: 'Construire maj7, 7 et m7 sur n’importe quelle note.',
    task: 'L’appli affiche le nom d’un accord de 7e. Joue ses notes ensemble. La quinte peut manquer, mais la tierce et la 7e doivent y être.',
    lesson: [
      'On ajoute une 4e note, une tierce au-dessus de la quinte. Trois couleurs à connaître :',
      '<b>maj7</b> (CM7 = Do Mi Sol Si) : la 7e est un demi-ton sous l’octave. Doux, rêveur.',
      '<b>7</b> (C7 = Do Mi Sol Si♭) : la 7e est un ton sous l’octave. C’est l’accord de tension (V7).',
      '<b>m7</b> (Cm7 = Do Mi♭ Sol Si♭) : mineur avec la 7e un ton sous l’octave. Très utilisé en soul et en jazz.',
    ],
    example: () => [chord(0, 'M7'), chord(0, '7'), chord(0, 'm7')],
  },
  {
    id: 'mineur', n: 14, kind: 'degree', rounds: 10, title: 'Les accords d’une gamme mineure',
    goal: 'Construire les accords d’un morceau en mineur, et comprendre pourquoi le V est majeur.',
    task: 'L’appli donne une tonalité mineure et un chiffre romain. Joue l’accord correspondant.',
    lesson: [
      'Avec la mineure naturelle, on obtient : <b>i ii° ♭III iv v ♭VI ♭VII</b>. (♭ = l’accord est construit un demi-ton plus bas qu’en majeur.)',
      'Mais un v mineur ne donne pas envie de revenir à la maison. On prend presque toujours <b>V majeur ou V7</b>, avec la 7e montée de la mineure harmonique.',
      'C’est exactement l’intro de Bruno en Do mineur : A♭ (♭VI) – G7 (V7) – Cm (i).',
    ],
    example: () => [chord(9, 'm'), chord(2, 'm'), chord(4, '7'), chord(9, 'm')],
  },
  {
    id: 'enchainer', n: 15, kind: 'chain', rounds: 4, title: 'Enchaîner sans sauter (renversements)',
    goal: 'Passer d’un accord à l’autre en bougeant la main le moins possible.',
    task: 'Joue les accords dans l’ordre. Un accord n’est validé que si ta main droite ne saute pas : chaque note bouge de 2 demi-tons au plus, ou reste en place.',
    lesson: [
      'Un accord peut se jouer dans plusieurs ordres : Do–Mi–Sol, Mi–Sol–Do, Sol–Do–Mi. Ce sont ses <b>renversements</b>.',
      'Pour enchaîner comme un pianiste, on <b>garde les notes communes</b> et on déplace les autres du plus petit pas possible.',
      'La basse (main gauche) peut sauter, elle : seule la main droite est vérifiée.',
    ],
    example: () => ({ chain: [chord(0, 'maj'), chord(5, 'maj'), chord(7, 'maj'), chord(0, 'maj')] }),
  },
  {
    id: 'cercle', n: 16, kind: 'chain', rounds: 4, title: 'Le tour du cercle, sans sauter',
    goal: 'Ancrer les accords en suivant la boussole, la main toujours au plus près.',
    task: 'Suis le chemin tracé sur la boussole, accord par accord. Comme à l’étape précédente, ta main droite ne doit pas sauter : garde les notes communes et déplace les autres d’un petit pas.',
    lesson: [
      'Sur la boussole, deux cases voisines partagent <b>une note</b> (Do et Sol ont Sol en commun) ; une case et celle juste à l’intérieur (Do et Lam) en partagent <b>deux</b>.',
      'Faire le tour du cercle, c’est enchaîner les 12 accords majeurs (ou mineurs) : à chaque pas, garde la note commune et glisse les deux autres d’un ton ou d’un demi-ton.',
      'Les chemins au hasard mélangent les trois pas possibles : la case de droite, la case de gauche, ou la relative (vers l’intérieur ou l’extérieur).',
    ],
    example: () => ({ chain: [chord(0, 'maj'), chord(7, 'maj'), chord(2, 'maj'), chord(9, 'maj')] }),
  },
  {
    id: 'defis', n: 17, kind: 'drills', rounds: 0, title: 'Les défis : tension, transposition, oreille',
    goal: 'Mélanger tout ce qui précède, sur de vraies situations de morceaux.',
    task: '',
    lesson: [],
  },
];
/**
 * Échauffement de chaque séance (hors parcours) : le motif des 7 accords, appliqué à une tonalité
 * majeure ou mineure. Court, tous les jours, pour que la couleur de chaque degré devienne un réflexe.
 */
export const MOTIF = {
  id: 'motif', n: 0, kind: 'degree', rounds: 6, title: 'Échauffement : le motif des accords',
  goal: 'Savoir sans compter la couleur de chaque accord d’une tonalité, majeure ou mineure.',
  task: 'Une tonalité et un degré : joue l’accord. Le motif ne change jamais. Majeur : I ii iii IV V vi vii° · mineur : i ii° ♭III iv v (souvent V) ♭VI ♭VII.',
  lesson: [
    'Les accords d’une tonalité suivent toujours le même motif. En majeur : <b>Maj min min Maj Maj min dim</b>, soit I ii iii IV V vi vii°.',
    'En mineur, c’est le même motif démarré au 6e degré (le relatif) : <b>min dim Maj min min Maj Maj</b>, soit i ii° ♭III iv v ♭VI ♭VII. Le v devient souvent V majeur, pour la tension.',
    'Exemple : en Fa♯ mineur (mêmes notes que La majeur, 3 dièses), Si est le 4e degré, donc <b>Si mineur</b>. Pas besoin de compter les demi-tons : tu le lis dans le motif.',
    'Quelques accords chaque jour, en échauffement : le but est que ça devienne automatique.',
  ],
  example: () => MAJOR_DEGREES.slice(0, 6).map((d) => chord(d.off, d.q)),
};

export const stepById = (id) => (id === MOTIF.id ? MOTIF : STEPS.find((s) => s.id === id));

/** Étape recommandée : la première pas encore validée. */
export function currentStep(progress) {
  return STEPS.find((s) => s.kind !== 'drills' && !progress[s.id]?.validated) || STEPS[STEPS.length - 1];
}

/** Séance du jour : une révision (étape déjà validée), puis l'étape en cours. */
export function sessionPlan(progress, rng = Math.random, targeted = null) {
  const cur = currentStep(progress);
  const done = STEPS.filter((s) => s.kind !== 'drills' && progress[s.id]?.validated && s.id !== cur.id);
  const plan = [];
  if (targeted) plan.push(targeted); // ce qui accroche passe avant une révision au hasard
  else if (done.length) {
    // La révision se fait souvent à l'envers : reconnaître ce qu'on sait déjà jouer.
    const r = pick(done, rng);
    const inv = canReverse(r) && (!progress[r.id + INV]?.validated || rng() < 0.5);
    plan.push({ id: r.id, rounds: 4, review: true, ...(inv ? { inv: true } : {}) });
  }
  if (cur.kind === 'drills') plan.push({ id: 'tension' }, { id: 'tour' }, { id: 'mystere' });
  else plan.push({ id: cur.id });
  // l'échauffement, dès que les accords majeurs et mineurs sont connus
  if (progress.triades?.validated) plan.unshift({ id: MOTIF.id, rounds: 4, warm: true });
  return plan;
}

/** Une étape est validée quand au moins 80 % des exercices sont réussis du premier coup. */
export const isPass = (first, rounds) => first >= Math.ceil(rounds * 0.8);

/** Ce qui reste fixe pendant une étape (la tonalité pour les exercices d'oreille). */
export function startStep(step, sessions = 0, rng = Math.random, focus = null) {
  const ctx = { sessions, ...(focus ? { focus } : {}) };
  if (step.kind === 'ear' && step.id !== 'oreille') {
    const key = { tonic: pick(pool(MAJOR_ORDER, sessions, ctx), rng), mode: 'major' };
    ctx.key = key;
    ctx.cadence = voiceAll([0, 5, 7, 0].map((o, i) => chord(key.tonic + o, 'maj')));
  }
  return ctx;
}

/** Un exercice de l'étape. `last` : l'exercice précédent (pour ne pas répéter). */
export function makeRound(step, ctx, rng = Math.random, last = null, fr = false) {
  const s = ctx.sessions;
  const fresh = (make) => { let r, n = 0; do r = make(); while (last && r.sig === last.sig && ++n < 8); return r; };

  if (step.kind === 'chord') {
    return fresh(() => {
      const q = step.id === 'triades' ? pick(['maj', 'm'], rng) : pick(['M7', '7', 'm7'], rng);
      const target = chord(pick(pool(MAJOR_ORDER, s, ctx), rng), q);
      const key = ownKey(target);
      return { sig: target.root + q, key, target, midis: voice(target), big: chordName(target, key, fr) };
    });
  }
  if (step.kind === 'degree') {
    return fresh(() => {
      const minor = step.id === 'mineur' || (step.id === 'motif' && rng() < 0.35);
      const key = { tonic: pick(pool(minor ? MINOR_ORDER : MAJOR_ORDER, s, ctx), rng), mode: minor ? 'minor' : 'major' };
      const d = pick(minor ? MINOR_DEGREES : MAJOR_DEGREES, rng);
      const target = chord(key.tonic + d.off, d.q);
      return { sig: key.tonic + d.roman, key, target, roman: d.roman, midis: voice(target), big: d.roman };
    });
  }
  if (step.id === 'majeures') {
    return fresh(() => {
      const key = { tonic: pick(pool(MAJOR_ORDER, s, ctx), rng), mode: 'major' };
      return { sig: key.tonic, ...scaleData(key, MAJOR, fr), big: keyName(key, fr) };
    });
  }
  if (step.id === 'relatives') {
    return fresh(() => {
      const fromMajor = rng() < 0.5, relative = rng() < 0.6;
      const src = fromMajor ? { tonic: pick(pool(MAJOR_ORDER, s, ctx), rng), mode: 'major' } : { tonic: pick(pool(MINOR_ORDER, s, ctx), rng), mode: 'minor' };
      const key = relative
        ? (fromMajor ? { tonic: pc(src.tonic - 3), mode: 'minor' } : { tonic: pc(src.tonic + 3), mode: 'major' })
        : { tonic: src.tonic, mode: fromMajor ? 'minor' : 'major' };
      const what = (relative ? 'Relative ' : 'Homonyme ') + (fromMajor ? 'mineure' : 'majeure');
      const why = relative
        ? `mêmes notes que ${keyName(src, fr)}, en partant de ${spell(key.tonic, key, fr)}`
        : `même tonique que ${keyName(src, fr)}, autre couleur`;
      return {
        sig: src.tonic + src.mode + relative, ...scaleData(key, key.mode === 'major' ? MAJOR : NAT_MINOR, fr), wheelKey: src,
        big: `${what} de ${keyName(src, fr)}`, answerName: keyName(key, fr) + (key.mode === 'minor' ? ' naturelle' : ''), why,
        sub: relative ? 'Relative = mêmes notes. Trouve sa tonique, puis joue ses 8 notes en montant.' : 'Homonyme = même tonique. Joue la gamme de l’autre couleur, 8 notes en montant.',
      };
    });
  }
  if (step.id === 'transposer') {
    return fresh(() => {
      const motif = pick(MOTIFS, rng);
      const order = pool(MAJOR_ORDER, s, ctx);
      const from = { tonic: pick(order, rng), mode: 'major' };
      let to; do to = { tonic: pick(order.length > 1 ? order : MAJOR_ORDER.slice(0, 3), rng), mode: 'major' }; while (to.tonic === from.tonic);
      const at = (key) => motif.map((dg) => pc(key.tonic + MAJOR[dg]));
      const base = (key) => 57 + pc(key.tonic - 57);
      const src = at(from).map((p, i) => base(from) + MAJOR[motif[i]]);
      const pcs = at(to);
      return {
        sig: motif.join() + to.tonic, key: to, wheelKey: to, pcs, midis: motif.map((dg) => base(to) + MAJOR[dg]),
        names: pcs.map((p) => spell(p, to, fr)), big: 'Transpose en ' + keyName(to, fr), answerName: 'Mélodie en ' + keyName(to, fr),
        source: { key: from, midis: src, names: at(from).map((p) => spell(p, from, fr)), degrees: motif.map((dg) => dg + 1) },
        sub: `La mélodie en ${keyName(from, fr)} : ${at(from).map((p) => spell(p, from, fr)).join(' – ')} (degrés ${motif.map((dg) => dg + 1).join(' – ')}). Rejoue-la en ${keyName(to, fr)}.`,
      };
    });
  }
  if (step.id === 'mineures') {
    return fresh(() => {
      const harmonic = rng() < 0.5;
      const key = { tonic: pick(pool(MINOR_ORDER, s, ctx), rng), mode: 'minor' };
      const offs = [0, 2, 3, 5, 7, 8, harmonic ? 11 : 10, 12];
      const pcs = offs.map((o) => pc(key.tonic + o));
      const base = 57 + pc(key.tonic - 57); // tonique entre La2 et Sol♯3
      return {
        sig: key.tonic + '' + harmonic, key, harmonic, pcs, midis: offs.map((o) => base + o),
        names: pcs.map((p) => spell(p, key, fr)), big: keyName(key, fr) + (harmonic ? ' harmonique' : ' naturelle'),
      };
    });
  }
  if (step.id === 'melodie') {
    const degs = s >= 2 ? [0, 1, 2, 3, 4, 5, 6] : s >= 1 ? [0, 1, 2, 3, 4] : [0, 2, 4];
    return fresh(() => {
      const dg = pick(degs, rng);
      const base = 60 + pc(ctx.key.tonic - 60); // tonique entre Do4 et Si4
      const note = base + MAJOR[dg];
      // retour vers la tonique, note par note (vers le bas jusqu'au 4, vers le haut à partir du 5)
      const path = dg <= 3 ? MAJOR.slice(0, dg + 1).reverse() : MAJOR.slice(dg, 8);
      return {
        sig: dg, key: ctx.key, notePc: pc(note), note, answer: String(dg + 1), degree: dg + 1,
        name: spell(note, ctx.key, fr),
        choices: degs.map((x) => ({ id: String(x + 1), label: x === 0 ? '1 · tonique' : String(x + 1) })),
        sound: [{ midis: ctx.cadence[0], dur: 1.1 }, { midis: [], dur: 0.35 }, { midis: [note], dur: 1.4 }],
        resolve: path.map((o) => ({ midis: [base + o], dur: 0.38 })),
      };
    });
  }
  if (step.id === 'basse') {
    return fresh(() => {
      const list = s >= 2 ? [...BASS_SUITES, ...BASS_INVERSIONS] : BASS_SUITES;
      const suite = pick(list, rng);
      const key = { tonic: pick(pool(MAJOR_ORDER, s, ctx), rng), mode: 'major' };
      const chords = suite.map(([o, q, b = o]) => chord(key.tonic + o, q, key.tonic + b));
      const midis = voiceAll(chords);
      const pcs = chords.map((c) => c.bass);
      const base = 45 + pc(key.tonic - 45);
      const bassMidis = suite.map(([o, , b = o]) => base + b);
      return {
        sig: suite.map((x) => x.join()).join() + key.tonic, key, wheelKey: key, pcs, midis: bassMidis, chords,
        names: pcs.map((p) => spell(p, key, fr)), big: 'Trouve la basse', answerName: 'La basse',
        why: 'degrés ' + suite.map(([o, , b = o]) => MAJOR.indexOf(b) + 1).join(' – '),
        sub: `En ${keyName(key, fr)}. Joue la note la plus grave de chaque accord, dans l’ordre.`,
        sound: midis.map((m) => ({ midis: m, dur: 1.2 })), bassOnly: bassMidis.map((m) => ({ midis: [m, m + 12], dur: 0.9 })),
      };
    });
  }
  if (step.kind === 'ear') {
    if (step.id === 'oreille') {
      return fresh(() => {
        const q = pick(['maj', 'm'], rng);
        const target = chord(pick(MAJOR_ORDER, rng), q);
        const midis = voice(target);
        const arp = midis.slice(1).map((m) => ({ midis: [m], dur: 0.45 }));
        return {
          sig: target.root + q, key: ownKey(target), target, midis, answer: q,
          choices: [{ id: 'maj', label: 'Majeur' }, { id: 'm', label: 'Mineur' }],
          sound: [...arp, { midis, dur: 1.6 }],
        };
      });
    }
    const opts = FUNCS[step.id];
    return fresh(() => {
      const f = pick(opts, rng);
      const target = chord(ctx.key.tonic + f.off, f.q);
      const midis = voice(target);
      return {
        sig: f.id, key: ctx.key, target, midis, answer: f.id, choices: opts.map((o) => ({ id: o.id, label: o.label })),
        sound: [{ midis: ctx.cadence[0], dur: 1.1 }, { midis: [], dur: 0.4 }, { midis, dur: 1.6 }],
      };
    });
  }
  if (step.kind === 'degseq') {
    // Une suite sur deux reprend la précédente dans une autre tonalité.
    const again = last && !last.second;
    const suite = again ? last.suite : pick(DEGREE_SUITES.filter((x) => !last || x !== last.suite), rng);
    const tonics = pool(MAJOR_ORDER, s, ctx).filter((t) => !again || t !== last.key.tonic);
    const key = { tonic: pick(tonics, rng), mode: 'major' };
    const chords = suite.map((r) => chord(key.tonic + DEG[r].off, DEG[r].q));
    return { sig: suite.join() + key.tonic, key, suite, second: !!again, romans: suite, chords, midis: voiceAll(chords) };
  }
  if (step.id === 'cercle') return fresh(() => circleRound(rng, s, null, null, ctx.songPaths || []));
  if (step.kind === 'chain') {
    return fresh(() => {
      const p = pick(CHAINS.filter((c) => s >= 1 || c.chords.length === 4 && c.mode === 'major'), rng);
      const key = { tonic: pick(pool(p.mode === 'minor' ? MINOR_ORDER : MAJOR_ORDER, s, ctx), rng), mode: p.mode };
      const chords = p.chords.map(([o, q]) => chord(key.tonic + o, q));
      return { sig: p.title + key.tonic, key, title: p.title, chords, midis: voiceAll(chords) };
    });
  }
  return null;
}

/**
 * Un chemin sur la boussole : le tour des majeures, le tour des mineures (6 cases à la suite,
 * dans un sens ou dans l'autre), ou un chemin au hasard de case voisine en case voisine.
 */
export function circleRound(rng = Math.random, sessions = 0, force = null, avoid = null, songs = [], forceDir) {
  // À partir de la 3e séance, un chemin sur trois impose un sens : chaque accord plus haut (ou plus bas).
  const dir = forceDir !== undefined ? forceDir : sessions >= 2 && rng() < 0.35 ? (rng() < 0.5 ? 'up' : 'down') : null;
  return withDir(plainCircle(rng, sessions, force, avoid, songs), dir);
}

/** Le même chemin, avec un sens imposé (ou sans : dir null). */
export function withDir(r, dir) {
  const base = { ...r, dir: null, sig: String(r.sig).replace(/(up|down)$/, ''), midis: voiceAll(r.chords) };
  return dir ? { ...base, dir, sig: base.sig + dir, midis: dirVoicing(r.chords, dir) } : base;
}

function plainCircle(rng, sessions, force, avoid, songs) {
  const kinds = sessions >= 1 ? ['maj', 'min', 'walk', 'walk'] : ['maj', 'min'];
  if (songs.length) kinds.push('song', 'song'); // tes morceaux reviennent souvent
  const kind = force || pick(kinds, rng);
  if (kind === 'song' && songs.length) return songRound(rng, songs, avoid);
  let start = Math.floor(rng() * 12);
  if (avoid !== null && start === avoid) start = (start + 1 + Math.floor(rng() * 11)) % 12; // « autre départ » : jamais le même
  const dir = rng() < 0.5 ? 7 : 5; // 7 : vers la droite (un dièse de plus), 5 : vers la gauche
  let chords;
  if (kind !== 'walk') {
    const q = kind === 'maj' ? 'maj' : 'm';
    chords = Array.from({ length: 6 }, (_, i) => chord(start + dir * i, q));
  } else {
    chords = [chord(start, rng() < 0.6 ? 'maj' : 'm')];
    let lastMove = null;
    while (chords.length < 6) {
      const c = chords[chords.length - 1];
      const rel = c.quality === 'maj' ? chord(c.root + 9, 'm') : chord(c.root + 3, 'maj');
      const moves = [['r', chord(c.root + 7, c.quality)], ['l', chord(c.root + 5, c.quality)], ['x', rel]]
        .filter(([m]) => !(lastMove === 'r' && m === 'l') && !(lastMove === 'l' && m === 'r') && !(lastMove === 'x' && m === 'x'));
      const [m, next] = pick(moves, rng);
      lastMove = m;
      chords.push(next);
    }
  }
  const first = chords[0];
  const key = { tonic: first.root, mode: first.quality === 'm' ? 'minor' : 'major' };
  const title = kind === 'maj' ? 'Le tour des majeures' : kind === 'min' ? 'Le tour des mineures' : 'Un chemin au hasard';
  return { sig: kind + start + dir, key, title, circle: true, circleKind: kind, start, chords, midis: voiceAll(chords) };
}

/**
 * Les chemins de tes morceaux : une partie (au moins 3 accords différents), avec ses accords
 * tels que tu les as relevés, renversements compris, 8 au plus.
 */
export function songPaths(songs) {
  const out = [];
  for (const song of songs || []) {
    const all = song.sections.flatMap((s) => s.chords);
    const key = song.key || guessKeys(all)[0];
    if (!key) continue;
    for (const sec of song.sections) {
      const chords = [];
      for (const c of sec.chords) {
        const ch = { root: c.root, quality: c.quality, bass: c.bass ?? c.root };
        const prev = chords[chords.length - 1];
        if (prev && prev.root === ch.root && prev.quality === ch.quality && prev.bass === ch.bass) continue;
        chords.push(ch);
      }
      if (new Set(chords.map((c) => c.root + c.quality)).size < 3) continue;
      // titre court : « ENCANTO ✨ We Don't Talk About Bruno | piano version… » → avant le « | »
      const short = String(song.title).split(/\s[|(\[–-]\s?/)[0].trim() || song.title;
      out.push({ id: song.id + ':' + sec.name, title: short + ' · ' + sec.name, key, chords: chords.slice(0, 8) });
    }
  }
  return out;
}

/** Un chemin tiré de tes morceaux ; « autre départ » : la même partie, commencée sur un autre accord. */
function songRound(rng, songs, avoid = null) {
  const p = avoid && avoid.song ? songs.find((x) => x.id === avoid.song) || pick(songs, rng) : pick(songs, rng);
  let start = 0;
  if (avoid && avoid.song === p.id) start = (avoid.start + 1 + Math.floor(rng() * (p.chords.length - 1))) % p.chords.length;
  const chords = [...p.chords.slice(start), ...p.chords.slice(0, start)];
  return { sig: 'song' + p.id + start, key: p.key, title: p.title, circle: true, circleKind: 'song', song: p.id, start, chords, midis: voiceAll(chords) };
}

/** La main droite (sans une vraie basse de main gauche, sans les octaves doublées). */
export function rightHand(xs) {
  const v = [...xs].sort((a, b) => a - b);
  const r = v.length >= 3 && v[1] - v[0] >= 7 ? v.slice(1) : v;
  return r.filter((n, i) => !r.slice(0, i).some((m) => pc(m) === pc(n)));
}
const mean = (xs) => xs.reduce((s, n) => s + n, 0) / xs.length;

/** La main droite est-elle allée dans le bon sens ? (sa hauteur moyenne monte, ou descend) */
export function goes(held, prevHeld, dir) {
  if (!dir || !prevHeld || prevHeld.length < 2) return true;
  const a = mean(rightHand(prevHeld)), b = mean(rightHand(held));
  return dir === 'up' ? b > a : b < a;
}

/**
 * Des positions qui montent (ou descendent) à chaque accord, en bougeant chaque doigt d'une tierce
 * au plus : la position que l'indice allume.
 */
export function dirVoicing(chords, dir) {
  const out = [];
  let prev = null;
  for (const ch of chords) {
    let tones = [...new Set(chordPcs(ch))];
    if (tones.length > 4) tones = tones.filter((p) => p !== pc(ch.root + 7)).slice(0, 4);
    const cands = [];
    for (let lo = 45; lo <= 84; lo++) {
      if (!tones.includes(pc(lo))) continue;
      const notes = [lo];
      while (notes.length < tones.length) {
        let n = notes[notes.length - 1] + 1;
        while (!tones.includes(pc(n)) || notes.some((m) => pc(m) === pc(n))) n++;
        notes.push(n);
      }
      cands.push(notes);
    }
    let best;
    if (!prev) {
      const aim = dir === 'up' ? 55 : 72; // on part bas pour monter, haut pour descendre
      best = cands.reduce((a, b) => (Math.abs(mean(b) - aim) < Math.abs(mean(a) - aim) ? b : a));
    } else {
      const way = (c) => (dir === 'up' ? mean(c) > mean(prev) : mean(c) < mean(prev));
      const cost = (c) => c.reduce((s, n) => s + Math.min(...prev.map((m) => Math.abs(m - n))), 0);
      const ok = cands.filter((c) => way(c) && smooth(c, prev, 4));
      const pool = ok.length ? ok : cands.filter(way);
      best = (pool.length ? pool : cands).reduce((a, b) => (cost(b) < cost(a) ? b : a));
    }
    out.push(best);
    prev = best;
  }
  return out;
}

/**
 * La main droite a-t-elle bougé sans sauter ? Chaque note à `max` demi-tons au plus d'une note
 * d'avant : 2 d'ordinaire, 4 (une tierce) quand le chemin impose de monter ou de descendre.
 */
export function smooth(held, prevHeld, max = 2) {
  if (!prevHeld || prevHeld.length < 2) return true;
  // La main droite : la note la plus grave est mise de côté seulement si c'est une vraie basse
  // (main gauche, à une quinte ou plus du reste) ; s'il joue tout d'une main, toutes ses notes comptent.
  // Les octaves doublées (une note déjà présente plus bas, jouée en plus ou ajoutée par le clavier) ne comptent pas.
  const up = (xs) => {
    const v = [...xs].sort((a, b) => a - b);
    const r = v.length >= 3 && v[1] - v[0] >= 7 ? v.slice(1) : v;
    return r.filter((n, i) => !r.slice(0, i).some((m) => pc(m) === pc(n)));
  };
  const prev = up(prevHeld);
  return up(held).every((n) => prev.some((m) => Math.abs(m - n) <= max));
}

/** Vérifie une note de gamme : 'next' (bonne note), 'same' (rejouée), 'wrong'. */
export function scaleNote(n, round, pos) {
  if (pc(n) === round.pcs[pos]) return 'next';
  if (pos > 0 && pc(n) === round.pcs[pos - 1]) return 'same';
  return 'wrong';
}

export const checkChord = (held, round) => matches(held, round.target);

/** Notes d'un accord, écrites pour l'affichage. */
export const chordNotes = notesOf;

// ───────────────────────────────────────── gammes

const MAJOR = [0, 2, 4, 5, 7, 9, 11, 12];
const NAT_MINOR = [0, 2, 3, 5, 7, 8, 10, 12];
// petites mélodies, en degrés de la gamme majeure (0 = tonique)
const MOTIFS = [[0, 1, 2, 4], [4, 3, 2, 1, 0], [0, 2, 4, 2, 0], [0, 1, 2, 3, 4], [2, 1, 0, 1, 2], [4, 5, 4, 2, 0], [0, 4, 5, 4], [0, 2, 1, 3, 2, 4]];

// suites pour la basse : [décalage, qualité, basse si différente]
const BASS_SUITES = [
  [[0, 'maj'], [7, 'maj'], [9, 'm'], [5, 'maj']], [[0, 'maj'], [5, 'maj'], [7, 'maj'], [0, 'maj']], [[9, 'm'], [5, 'maj'], [0, 'maj'], [7, 'maj']],
  [[0, 'maj'], [9, 'm'], [5, 'maj'], [7, 'maj']], [[2, 'm'], [7, 'maj'], [0, 'maj']], [[0, 'maj'], [4, 'm'], [5, 'maj'], [7, 'maj']],
];
const BASS_INVERSIONS = [
  [[0, 'maj'], [7, 'maj', 11], [9, 'm'], [5, 'maj']], // la basse descend : 1 7 6 4
  [[0, 'maj'], [0, 'maj', 4], [5, 'maj'], [7, 'maj']], // 1 3 4 5
  [[9, 'm'], [7, 'maj'], [5, 'maj'], [4, 'maj']], // 6 5 4 3, avec un III majeur
  [[5, 'maj'], [0, 'maj', 4], [2, 'm'], [0, 'maj']], // 4 3 2 1
];

function scaleData(key, offs, fr) {
  const pcs = offs.map((o) => pc(key.tonic + o));
  const base = 57 + pc(key.tonic - 57);
  return { key, pcs, midis: offs.map((o) => base + o), names: pcs.map((p) => spell(p, key, fr)) };
}

// ───────────────────────────────────────── à l'envers : reconnaître au lieu de jouer

export const INV = '~inv';
export const REVERSIBLE = ['chord', 'scale', 'degree', 'degseq'];
export const canReverse = (step) => REVERSIBLE.includes(step.kind) && !['relatives', 'transposer'].includes(step.id);

export const REVERSE_TASK = {
  chord: 'Les touches d’un accord s’allument et il sonne. Trouve son nom parmi les propositions. Astuce : cherche la fondamentale, puis compte les demi-tons jusqu’à la note du milieu.',
  scale: 'Une gamme est jouée en montant, ses touches s’allument une à une. Trouve laquelle c’est : la première note est la tonique, puis regarde les notes noires.',
  degree: 'Dans la tonalité affichée, un accord s’allume et sonne. Trouve son degré : sur quelle note de la gamme est-il construit ?',
  degseq: 'Dans la tonalité affichée, une suite d’accords est jouée, et leurs touches s’allument l’une après l’autre. Trouve la suite de degrés.',
};

const shuffle = (arr, rng) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const IV = Object.fromEntries(QUALITIES.map((q) => [q.id, q.iv]));
/** Accord en position fondamentale, serré autour du do central. */
const closeVoicing = (ch) => { const r = 55 + pc(ch.root - 55); return IV[ch.quality].map((x) => r + x); };

/** Un exercice « à l'envers » : des notes sont montrées et jouées, il faut dire ce que c'est. */
export function makeReverse(step, ctx, rng = Math.random, last = null, fr = false) {
  const s = ctx.sessions;
  const fresh = (make) => { let r, n = 0; do r = make(); while (last && r.sig === last.sig && ++n < 8); return r; };
  const nameOf = (ch) => chordName(ch, ownKey(ch), fr);

  if (step.kind === 'chord') {
    return fresh(() => {
      const triad = step.id === 'triades';
      const q = triad ? pick(['maj', 'm'], rng) : pick(['M7', '7', 'm7'], rng);
      const target = chord(pick(pool(MAJOR_ORDER, s, ctx), rng), q);
      const others = triad
        ? [chord(target.root, q === 'maj' ? 'm' : 'maj'), chord(target.root + (q === 'maj' ? 9 : 3), q === 'maj' ? 'm' : 'maj'), chord(target.root + 7, q)]
        : [...['M7', '7', 'm7'].filter((x) => x !== q).map((x) => chord(target.root, x)), chord(target.root + 5, q)];
      const opts = [target, ...others].map((c) => ({ id: c.root + c.quality, label: nameOf(c) }));
      // en fondamentale au début, renversé (voicing de pianiste) ensuite
      const midis = s >= 2 ? voice(target) : closeVoicing(target);
      return {
        sig: target.root + q, inv: true, key: ownKey(target), target, midis, show: midis,
        answer: opts[0].id, choices: shuffle(opts, rng), sound: [...midis.map((m) => ({ midis: [m], dur: 0.4 })), { midis, dur: 1.6 }],
      };
    });
  }
  if (step.id === 'majeures') {
    const r = makeRound(step, ctx, rng, last, fr);
    const t = r.key.tonic;
    const maj = (x) => ({ id: 'M' + pc(x), label: keyName({ tonic: pc(x), mode: 'major' }, fr) });
    const opts = [maj(t), maj(t + 7), maj(t + 5), { id: 'm' + pc(t - 3), label: keyName({ tonic: pc(t - 3), mode: 'minor' }, fr) + ' naturelle' }];
    return { ...r, inv: true, show: [], answer: opts[0].id, choices: shuffle(opts, rng), sound: r.midis.map((m) => ({ midis: [m], dur: 0.4 })), seq: r.midis.map((m) => [m]) };
  }
  if (step.kind === 'scale') {
    const r = makeRound(step, ctx, rng, last, fr);
    const t = r.key.tonic;
    const opts = [
      { id: t + (r.harmonic ? 'h' : 'n'), label: r.big },
      { id: t + (r.harmonic ? 'n' : 'h'), label: keyName(r.key, fr) + (r.harmonic ? ' naturelle' : ' harmonique') },
      { id: 'M' + pc(t + 3), label: keyName({ tonic: pc(t + 3), mode: 'major' }, fr) },
      { id: pc(t + 7) + 'n', label: keyName({ tonic: pc(t + 7), mode: 'minor' }, fr) + ' naturelle' },
    ];
    return { ...r, inv: true, show: [], answer: opts[0].id, choices: shuffle(opts, rng), sound: r.midis.map((m) => ({ midis: [m], dur: 0.4 })), seq: r.midis.map((m) => [m]) };
  }
  if (step.kind === 'degree') {
    const r = makeRound(step, ctx, rng, last, fr);
    const minor = step.id === 'mineur';
    const opts = (minor ? MINOR_DEGREES : MAJOR_DEGREES).map((d) => ({ id: d.roman, label: d.roman }));
    const midis = s >= 2 ? r.midis : closeVoicing(r.target);
    const tonic = chord(r.key.tonic, minor ? 'm' : 'maj');
    return {
      ...r, inv: true, midis, show: midis, answer: r.roman, choices: opts,
      sound: [{ midis: voice(tonic), dur: 1 }, { midis: [], dur: 0.4 }, { midis, dur: 1.6 }],
    };
  }
  if (step.kind === 'degseq') {
    const r = makeRound(step, ctx, rng, null, fr);
    const same = DEGREE_SUITES.filter((x) => x !== r.suite && x.length === r.suite.length);
    const opts = [r.suite, ...shuffle(same, rng).slice(0, 3)].map((x) => ({ id: x.join('-'), label: x.join(' – ') }));
    return {
      ...r, second: true, inv: true, show: [], answer: opts[0].id, choices: shuffle(opts, rng),
      sound: r.midis.map((m) => ({ midis: m, dur: 1.2 })), seq: r.midis,
    };
  }
  return null;
}
