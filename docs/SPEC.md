# Riddle Waddle — Spécification

Jeu de programmation pour enfants (GS → CM2), inspiré de TuxBot (Primàbord / RUN Mayenne).
Le héros parcourt une grille et doit ramasser des objets et/ou atteindre une arrivée, en suivant un programme
construit avec des blocs.

## Cibles de livraison

| Cible | Comment | Notes |
|---|---|---|---|
| Site web | Vercel, preset Vite zero-config | `npm run build` → `dist/` |
| Local (dev) | `npm run serve` (`npx http-server dist`) | build relatif (`base: './'`) |
| Hors ligne | `dist/download/riddle-waddle.html` | fichier unique (vite-plugin-singlefile), double-clic, aucune installation |
| App installée | site web + manifeste + service worker (vite-plugin-pwa, build web seulement) | écran d'accueil, plein écran, hors ligne après la 1re visite |

**App installable (PWA)** : `manifest.webmanifest` et service worker générés par vite-plugin-pwa (`vite.config.ts`),
qui précharge tout le jeu sauf `download/`, `og-image.png` et `404.html`. Mise à jour `autoUpdate` : la nouvelle
version s'installe en arrière-plan, puis `initUpdates` (`src/pwa.ts`) recharge la page **sur l'accueil ou la carte
seulement** (tout de suite si le joueur y est et ne tape rien, sinon en y revenant), jamais en pleine partie ni dans
le concepteur. Une app restée en mémoire ne navigue plus : au retour au premier plan, une vérification de mise à jour
est demandée (au plus une fois par heure). Icônes
`public/icons/` (192, 512, maskable 512, `apple-touch-icon` 180) rendues depuis `src/assets/app-icon.svg` par
`scripts/app-icons.sh` (manchot derrière un bloc de code) ; le favicon (`public/favicon.svg`, portrait du manchot)
est un dessin à part, plus simple, lisible en 16 px.
Sur téléphone et tablette (`pointer: coarse`), un **bandeau** en bas de l'accueil et de la carte invite à installer
(« Installer » / « Plus tard » : masqué 7 jours, clé `riddle-waddle:install-banner-dismissed` ; aussi après lecture
de l'aide manuelle, l'installation à la main n'étant pas détectable) ; jamais pendant une partie.
Bouton « Installer l'app » (`src/pwa.ts`, `InstallButton`) sur l'accueil (masqué tant que le bandeau est là) et
dans Réglages > Sauvegarde, affiché seulement s'il sert : Chromium (Android, Chrome/Edge ordinateur) ouvre sa fenêtre d'installation
(`beforeinstallprompt`) ; iOS/iPadOS n'a pas d'API, le bouton ouvre une aide (Partager → Sur l'écran d'accueil)
qui prévient que l'app installée ne voit pas la progression de Safari (stockage séparé : passer par
l'export/import) ; Firefox Android n'a pas d'API non plus, le bouton ouvre une aide (menu ⋮ → Ajouter à l'écran
d'accueil), sans avertissement (Android partage le stockage). Masqué une fois installé
(`display-mode: standalone`), dans la version hors ligne et là où rien n'est proposé (Firefox et Safari sur
ordinateur).

Routage par hash (`#/play/<id>`) : aucune réécriture serveur, fonctionne en `file://`.
Navigateurs : Safari 14+ (anciens iPad scolaires), Chrome/Edge/Firefox récents.

## Moteur (`src/engine`)

- **Grille** de taille variable (4×4 → 10×10 conseillé).
- **Comportements de cases** : `floor`, `block` (bloque, « boum »), `hazard` (chute), `collect` (objet),
  `goal` (arrivée), `slide` (glisse jusqu'à un obstacle), `teleport` (paires).
- **Objectif** : ramasser tous les objets **et**, s'il y a une arrivée, terminer dessus. Évalué en fin de programme.
- **Blocs** : déplacements absolus (`move` ↑↓←→) ou relatifs (`forward`, `backward`, `turnLeft`, `turnRight`)
  selon le mode du niveau ; `eat` (règle « manger ») ; `repeat N` ; `call` (une fonction) ; `if/else` ; `until` ;
  `switch` (« Selon ce qui est devant » : une branche par genre de case devant, une seule s'exécute).
- **Capteurs** (case devant le héros) : `free`, `obstacle`, `danger`, `item` ; plus `done` (objectif atteint).
  `free` = ni obstacle, ni danger, ni bord (un objet devant est aussi `free`).
- **Conditions** (`if`, `until`) : un capteur, éventuellement inversé par `not` (NON), et éventuellement combiné
  à un second capteur (lui aussi inversable) par `and` (ET) ou `or` (OU). Pas de parenthèses ni de 3e capteur.
  `not`, `and`, `or` s'autorisent par niveau dans `blocks` comme des blocs, mais ne sont pas dans la palette :
  ce sont des options du menu de la condition, et ils **ne comptent pas** dans le nombre de blocs.
- **`switch`** : la case devant est classée dans **un seul** genre, le premier qui s'applique dans l'ordre
  `item` (objet pas encore ramassé), `danger`, `obstacle` (rocher ou bord), sinon `free`. Les branches vides ne
  font rien. Le bloc compte pour 1, plus son contenu.
- **Variantes** : un niveau peut avoir plusieurs grilles ; le programme doit gagner sur toutes.
- Garde-fous : 400 actions max, 3000 opérations, profondeur d'appel 40 → issue `tooLong`.

## Format de niveau (`levels/<NN-monde>/<NN>.json`)

```json
{
  "id": "decouverte-01",
  "title": { "fr": "Premiers pas", "en": "First steps" },
  "hint": { "fr": "…", "en": "…" },
  "mode": "absolute",
  "blocks": ["move"],
  "maxBlocks": 24,
  "difficulty": 1,
  "rules": { "eat": false },
  "legend": { "X": "mod-id:tile-id" },
  "variants": [{ "grid": ["......", ">.*...", "......"] }],
  "solution": { "main": "R R", "fn": "" },
  "stars": [2, 4]
}
```

Légende par défaut : `.` sol, `#` obstacle, `~` danger, `*` objet, `G` arrivée, `=` glisse, `1`-`9` téléporteurs
(par paires), `^ > v <` départ + orientation.

`world.json` dans chaque dossier : `{ "id", "title", "description", "color" }`. L'ordre suit les noms de fichiers.

**Notation compacte des programmes** (solutions, exports) : `U D L R` (absolu), `F B` (avancer/reculer),
`< >` (pivoter), `E` (manger), `P` (fonction), `3(…)` (répéter), `?cond(…)(…)` (si/sinon), `@cond(…)` (jusqu'à),
`%[item(…) danger(…) obstacle(…) free(…)]` (selon ; branches facultatives, dans n'importe quel ordre).
Une condition `cond` s'écrit `capteur`, `!capteur` (NON), `a&b` (ET), `a|b` (OU), avec `!` possible de chaque côté :
`?!free(>)`, `@done|danger(F)`, `?free&!item(F)(>)`.

**Étoiles** : 3 si nb de blocs ≤ solution de référence, 2 si ≤ référence + 2, sinon 1 (surchargeable via `stars`).
La 3e étoile demande aussi d'utiliser les notions de la référence, par famille : SI / SELON, NON / ET / OU, Fonction
(n'importe quel bloc de la famille compte ; les boucles ne comptent pas). Un raccourci qui s'en passe, comme une
boucle qui longe le mur dans un niveau de fonctions, plafonne à 2 étoiles, et l'écran de victoire dit quoi utiliser.

**Chrono** : mesure le temps de résolution, de l'ouverture du niveau au lancement du programme gagnant (la vitesse
d'animation ne compte pas), en pause quand la page est cachée. Il ne repart pas à zéro pendant la visite (« Rejouer »
ne peut donc pas améliorer le temps). Le meilleur temps est gardé par niveau, comme les étoiles (`progress.time`, ms),
affiché sur la carte et dans la fenêtre de victoire (« Nouveau record ! »). Les victoires en entraînement ne comptent pas.

Un test Vitest (`src/levels/levels.test.ts`) rejoue la solution de chaque niveau livré sur toutes ses variantes et
vérifie la campagne : au moins 20 niveaux par monde, `difficulty` présente, titres uniques en fr et en en (article initial
ignoré), et aucun bloc proposé avant le monde qui l'introduit (`call` seulement à partir de Fonctions, etc.).

## Campagne

180 niveaux originaux en 9 mondes de 20, regroupés par notion : Découverte (absolu), Boucles (absolu + répéter),
Boussole (relatif), Conditions (si / jusqu'à, variantes de terrain), Le contraire (NON), Et / Ou, Aiguillages (selon),
Fonctions, puis Le grand défi qui mélange toutes les notions. L'ordre des mondes suit le nom des dossiers
(`01-…` à `09-…`). Le thème est un choix du joueur, purement visuel.

**Difficulté** : `difficulty` 1 (facile), 2 (moyen), 3 (difficile), rapportée à toute la campagne ; pastilles
vertes / orange / rouges sur la carte et dans l'en-tête du niveau. Obligatoire pour les niveaux de la campagne.

**Aides automatiques** (`src/engine/help.ts`) : générées depuis la solution de référence, donc présentes sur
chaque niveau sans rédaction. Un bouton « 💡 Coup de pouce » apparaît après 2 lancements ratés ou 90 s sans
réussite ; chaque appui donne une aide plus précise : les blocs spéciaux utilisés, puis le nombre de blocs de la
solution, puis son premier bloc.

**Nouveaux blocs** (`newBlocks` dans `src/levels/index.ts`) : le premier niveau de la campagne qui propose un bloc
(calculé, aucun champ à remplir) s'ouvre sur une carte « Nouveau bloc ! » : icône du bloc, à quoi il sert, comment
s'en servir (clés `intro.<bloc>.what` / `.how`, aussi pour NON / ET / OU). Affichée tant que le niveau n'est pas
réussi ; le chrono et le délai du coup de pouce attendent qu'elle soit fermée. Rien pour les niveaux perso.

Déblocage linéaire dans l'ordre de la carte ; un niveau déjà réussi reste ouvert, pour que l'ajout de niveaux en fin
de monde ne bloque pas les joueurs dans les mondes suivants. Les niveaux difficiles ne murent pas un joueur : le monde
suivant s'ouvre aussi dès que sont réussis tous les niveaux faciles du monde, tous ceux qui introduisent un bloc (pour
ne pas sauter sa carte « Nouveau bloc ! ») et au moins 3 niveaux (`worldGate` dans `src/levels/index.ts`, calculé). L'écran de victoire du niveau qui l'ouvre
l'annonce (cadre à la couleur du monde, bouton « Monde suivant »), tant que le joueur n'y a réussi aucun niveau. Les identifiants de niveaux ne changent jamais
(la progression y est attachée).

## Thèmes et mods

Thèmes intégrés : Banquise, Espace, Jungle, Pirates, Ferme, Licorne, Ninja. **Le héros est le même manchot dans tous les thèmes**,
costumé selon l'univers. Un **mod** est un fichier `.json` unique (SVG en texte ou data URI) qui fournit couleurs,
fond, noms, sprites et éventuellement de **nouveaux types de cases** basés sur les comportements existants
(sauf `teleport`). Importé depuis les réglages, validé (`checkSvg`), stocké dans IndexedDB.
Détails, règles et pièges : [`MODDING.md`](MODDING.md).

### Visuels (par thème)

Format : **SVG**, `viewBox="0 0 100 100"`, sans texte ni `id`, < 4 Ko, lisible à 40 px, contours sombres épais.
Fichiers `src/themes/<id>/<rôle>.svg` — vérifiés par `src/themes/themes.test.ts`.

| Rôle | Contrainte | Banquise | Espace | Jungle | Pirates | Ferme | Licorne | Ninja |
|---|---|---|---|---|---|---|---|---|
| `hero` | manchot costumé, tourné vers la droite, ~80 % | écharpe rouge | cosmonaute | costume de dino | pirate | fermier | crinière arc-en-ciel et corne | bandeau et écharpe |
| `collect` | ~60 %, centré, transparent | poisson | étoile | œuf | pièce d'or | carotte | cœur en diamant | sceau (hanko) |
| `block` | ~90 %, posé au sol | rocher enneigé | astéroïde | rocher moussu | récif | botte de foin | cristaux | rocher de jardin zen |
| `hazard` | pleine case, opaque, **avec cadre de case** | eau | trou noir | lave | tourbillon | mare | slime rose | bassin d'encre |
| `goal` | ~85 %, transparent | igloo | base lunaire | nid | coffre | cabane | arc-en-ciel | pagode |
| `slide` | pleine case, opaque, **avec cadre de case**, motif sans direction | glace | tapis de gravité | boue | courant | flaque de boue | givre irisé | parquet ciré |
| `teleport` | ~80 %, transparent | trou magique | vortex | souche magique | bouteille | chapeau magique | portail magique | nuage de fumée |

Les cases doivent pouvoir **se compter** : damier `floorA`/`floorB` contrasté, grille (`grid`) dessinée au-dessus
des sprites, cadre sur les cases pleines. Global : `src/assets/logo.svg`, `public/favicon.svg`.

## Joueurs et sauvegarde

Profils multiples par appareil (prénom, avatar, couleur), déblocage linéaire avec ouverture anticipée du monde suivant (option « tout débloquer »
pour les enseignants), étoiles, export/import JSON. Stockage : `localStorage` (clé `riddle-waddle:v1`),
mods dans IndexedDB.

Mesure d'audience anonyme (PostHog, `src/analytics.ts`), bornée parce que le public est mineur : événements
explicites seulement (pages vues, niveau commencé / réussi / quitté, échecs, designer, export, téléchargement,
installation, langue, thème), sans autocapture, replay ni identifiant stocké (persistance mémoire, aucun profil). Jamais de
prénom ni de contenu créé (niveaux perso → `custom`, mods → `mod`). Suivi d'erreurs : erreurs non interceptées
et promesses rejetées seulement (jamais la console), y compris celles levées avant le chargement du SDK.
Absente de la version hors ligne et sans les variables `VITE_POSTHOG_*`.

## Concepteur de niveaux

Accessible depuis le bouton « Concepteur de niveaux » en haut de la carte (`#/designer`) ; la carte ne montre que
les niveaux. Peinture des cases (glisser pour peindre ; départ : re-cliquer pour
tourner ; téléporteurs numérotés par paires automatiquement ; cases des mods installés ajoutées à la `legend`),
taille 3–10, onglets de variantes, mode, blocs autorisés, maximum de blocs, règle « ramasser avec le bloc
d'action », solution de référence écrite avec l'éditeur du jeu, « Vérifier » (`validateLevel`), « Trouver une
solution » (solveur BFS sur des déplacements simples, une seule variante ; si « Répéter » est autorisé, 3 déplacements
identiques ou plus à la suite sont regroupés en boucle, jusqu'à 9). Copie d'un niveau de la campagne (liste groupée par monde, « 01 - Titre »), import/export JSON.
« Mes niveaux » en localStorage (`riddle-waddle:levels`) ; export JSON → `levels/<monde>/` → commit → Vercel redéploie.

## Interface

Responsive jusqu'au téléphone. Ajout de bloc par **tap**. Un bloc déjà posé se **fait glisser** au doigt ou à la souris pour le déplacer
dans sa liste (Pointer Events, pas le drag & drop HTML5, peu fiable sur iPad) ; on ne sort pas d'une boucle en glissant.
Curseur d'insertion type traitement de texte, « ⌫ » efface le bloc avant le curseur (au début d'une boucle vide,
il retire la boucle). Chaque liste (programme, corps de boucle, branches du « si » et du « selon ») se termine par une case « + »
qui place le curseur à sa fin : c'est elle qui permet de poser un bloc après une boucle plutôt que dedans. La liste
qui recevra le prochain bloc est entourée. Bouton ✕ sur chaque boucle / « si » / « selon » (deux appuis si elle n'est pas vide).
Le bloc juste avant le curseur (celui que « ⌫ » effacerait, donc le dernier posé) porte un badge ✕ qui le
supprime d'un appui, sans confirmation.
Sur téléphone (≤ 860 px de large ou ≤ 500 px de haut), l'écran de jeu tient sur un seul écran, sans défilement de page :
le plateau garde au moins 38 % de la hauteur (à partir de 6 colonnes, un appui l'affiche en grand par-dessus
l'écran, un 2e appui ou Échap le referme), les terrains deviennent des pastilles « 1 2 3 » à sa gauche, la bulle
est limitée à 2 lignes (1 sous 700 px de haut, ▾ la déplie par-dessus le plateau), le chrono et le compteur passent sur
la ligne du titre « Programme » (qui reste visible au défilement), la case Entraînement devient un bouton 👣 à côté de
Lancer, la boîte du programme grandit avec lui (au plus 35 % de l'écran) puis défile en suivant le bloc en cours, la
palette tient sur une rangée qui défile (un bord estompé avec un chevron ‹ › signale les blocs cachés de ce côté), et le
paysage met plateau et code côte à côte. Dans la boîte du programme, un glissement vertical fait défiler : pour déplacer
un bloc, on commence le geste **de côté** (`touch-action: pan-y`).
Modes : entraînement (un bloc = un pas), lancement complet, pas à pas. Sur un niveau à plusieurs terrains, « Lancer »
les enchaîne tous (et seul lui peut gagner le niveau) ; « Pas à pas » ne joue que le terrain affiché (onglet choisi, ou
celui qui vient d'échouer) : le réussir l'annonce, sans valider le niveau. Une glissade sur la glace se joue toujours d'un
seul trait (jamais case par case), dans les trois modes. Sons Web Audio + bouton muet.
FR / EN. Le libellé et l'icône du bloc d'action viennent du thème (« Manger », « Attraper »… + sprite `collect`).
Les phrases qui dépendent du thème utilisent `nouns` (genre de l'objet pour les accords, phrase de chute).
Apparence **Système / Clair / Sombre** (réglage global, défaut Système qui suit `prefers-color-scheme` en direct).
En sombre, les surfaces de l'interface passent en sombre ; le fond de page d'un thème clair est assombri dans sa
propre teinte (calculé, `src/themes/scheme.ts`) ; un thème déjà sombre (Espace) et le **plateau** (sols, grille,
sprites) ne changent jamais.
Réglages en onglets : **Général** (langue, apparence, son, vitesse, tout débloquer), **Thèmes** (thème du joueur,
mods), **Sauvegarde** (export/import, effacer la progression, installer l'app, version hors ligne).
