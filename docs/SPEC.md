# Riddle Waddle — Spécification

Jeu de programmation pour enfants (GS → CM2), inspiré de TuxBot (Primàbord / RUN Mayenne).
Le héros parcourt une grille et doit ramasser des objets et/ou atteindre une arrivée, en suivant un programme
construit avec des blocs.

## Cibles de livraison

| Cible | Comment | Notes |
|---|---|---|
| Site web | Vercel, preset Vite zero-config | `npm run build` → `dist/` |
| Local (dev) | `npm run serve` (`npx http-server dist`) | build relatif (`base: './'`) |
| Hors ligne | `dist/download/riddle-waddle.html` | fichier unique (vite-plugin-singlefile), double-clic, aucune installation |

Routage par hash (`#/play/<id>`) : aucune réécriture serveur, fonctionne en `file://`.
Navigateurs : Safari 14+ (anciens iPad scolaires), Chrome/Edge/Firefox récents.

## Moteur (`src/engine`)

- **Grille** de taille variable (4×4 → 10×10 conseillé).
- **Comportements de cases** : `floor`, `block` (bloque, « boum »), `hazard` (chute), `collect` (objet),
  `goal` (arrivée), `slide` (glisse jusqu'à un obstacle), `teleport` (paires).
- **Objectif** : ramasser tous les objets **et**, s'il y a une arrivée, terminer dessus. Évalué en fin de programme.
- **Blocs** : déplacements absolus (`move` ↑↓←→) ou relatifs (`forward`, `backward`, `turnLeft`, `turnRight`)
  selon le mode du niveau ; `eat` (règle « manger ») ; `repeat N` ; `call` (une fonction) ; `if/else` ; `until`.
- **Capteurs** (case devant le héros) : `free`, `obstacle`, `danger`, `item` ; plus `done` (objectif atteint).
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
`< >` (pivoter), `E` (manger), `P` (fonction), `3(…)` (répéter), `?capteur(…)(…)` (si/sinon), `@capteur(…)` (jusqu'à).

**Étoiles** : 3 si nb de blocs ≤ solution de référence, 2 si ≤ référence + 2, sinon 1 (surchargeable via `stars`).

Un test Vitest rejoue la solution de chaque niveau livré sur toutes ses variantes.

## Campagne

40 niveaux originaux en 5 mondes de 8 à 10 niveaux : Découverte (absolu), Boucles (absolu + répéter),
Boussole (relatif), Fonctions, Conditions (variantes de terrain). Le thème est un choix du joueur, purement visuel.

## Thèmes et mods

Thèmes intégrés : Banquise, Espace, Jungle, Pirates, Ferme. **Le héros est le même manchot dans tous les thèmes**,
costumé selon l'univers. Un **mod** est un fichier `.json` unique (SVG en texte ou data URI) qui fournit couleurs,
fond, noms, sprites et éventuellement de **nouveaux types de cases** basés sur les comportements existants
(sauf `teleport`). Importé depuis les réglages, validé (`checkSvg`), stocké dans IndexedDB.
Détails, règles et pièges : [`MODDING.md`](MODDING.md).

### Visuels (par thème)

Format : **SVG**, `viewBox="0 0 100 100"`, sans texte ni `id`, < 4 Ko, lisible à 40 px, contours sombres épais.
Fichiers `src/themes/<id>/<rôle>.svg` — vérifiés par `src/themes/themes.test.ts`.

| Rôle | Contrainte | Banquise | Espace | Jungle | Pirates | Ferme |
|---|---|---|---|---|---|---|
| `hero` | manchot costumé, tourné vers la droite, ~80 % | écharpe rouge | cosmonaute | costume de dino | pirate | fermier |
| `collect` | ~60 %, centré, transparent | poisson | étoile | œuf | pièce d'or | carotte |
| `block` | ~90 %, posé au sol | rocher enneigé | astéroïde | rocher moussu | récif | botte de foin |
| `hazard` | pleine case, opaque, **avec cadre de case** | eau | trou noir | lave | tourbillon | mare |
| `goal` | ~85 %, transparent | igloo | base lunaire | nid | coffre | cabane |
| `slide` | pleine case, opaque, **avec cadre de case**, motif sans direction | glace | tapis de gravité | boue | courant | flaque de boue |
| `teleport` | ~80 %, transparent | trou magique | vortex | souche magique | bouteille | chapeau magique |

Les cases doivent pouvoir **se compter** : damier `floorA`/`floorB` contrasté, grille (`grid`) dessinée au-dessus
des sprites, cadre sur les cases pleines. Global : `src/assets/logo.svg`, `public/favicon.svg`.

## Joueurs et sauvegarde

Profils multiples par appareil (prénom, avatar, couleur), déblocage linéaire (option « tout débloquer »
pour les enseignants), étoiles, export/import JSON. Stockage : `localStorage` (clé `riddle-waddle:v1`),
mods dans IndexedDB.

Mesure d'audience anonyme (PostHog, `src/analytics.ts`), bornée parce que le public est mineur : événements
explicites seulement (pages vues, niveau commencé / réussi / quitté, échecs, designer, export, téléchargement,
langue, thème), sans autocapture, replay ni identifiant stocké (persistance mémoire, aucun profil). Jamais de
prénom ni de contenu créé (niveaux perso → `custom`, mods → `mod`). Suivi d'erreurs : erreurs non interceptées
et promesses rejetées seulement (jamais la console), y compris celles levées avant le chargement du SDK.
Absente de la version hors ligne et sans les variables `VITE_POSTHOG_*`.

## Concepteur de niveaux

Accessible depuis la carte (`#/designer`). Peinture des cases (glisser pour peindre ; départ : re-cliquer pour
tourner ; téléporteurs numérotés par paires automatiquement ; cases des mods installés ajoutées à la `legend`),
taille 3–10, onglets de variantes, mode, blocs autorisés, maximum de blocs, règle « ramasser avec le bloc
d'action », solution de référence écrite avec l'éditeur du jeu, « Vérifier » (`validateLevel`), « Trouver une
solution » (solveur BFS sur des déplacements simples, une seule variante ; si « Répéter » est autorisé, 3 déplacements
identiques ou plus à la suite sont regroupés en boucle, jusqu'à 9). Copie d'un niveau de la campagne, import/export JSON.
« Mes niveaux » en localStorage (`riddle-waddle:levels`) ; export JSON → `levels/<monde>/` → commit → Vercel redéploie.

## Interface

Responsive jusqu'au téléphone. Ajout de bloc par **tap**. Un bloc déjà posé se **fait glisser** au doigt ou à la souris pour le déplacer
dans sa liste (Pointer Events, pas le drag & drop HTML5, peu fiable sur iPad) ; on ne sort pas d'une boucle en glissant.
Curseur d'insertion type traitement de texte, « ⌫ » efface le bloc avant le curseur (au début d'une boucle vide,
il retire la boucle). Chaque liste (programme, corps de boucle, branches du « si ») se termine par une case « + »
qui place le curseur à sa fin : c'est elle qui permet de poser un bloc après une boucle plutôt que dedans. La liste
qui recevra le prochain bloc est entourée. Bouton ✕ sur chaque boucle / « si » (deux appuis si elle n'est pas vide).
Le bloc juste avant le curseur (celui que « ⌫ » effacerait, donc le dernier posé) porte un badge ✕ qui le
supprime d'un appui, sans confirmation.
Modes : entraînement (un bloc = un pas), lancement complet, pas à pas. Sons Web Audio + bouton muet.
FR / EN. Le libellé et l'icône du bloc d'action viennent du thème (« Manger », « Attraper »… + sprite `collect`).
Les phrases qui dépendent du thème utilisent `nouns` (genre de l'objet pour les accords, phrase de chute).
Apparence **Système / Clair / Sombre** (réglage global, défaut Système qui suit `prefers-color-scheme` en direct).
En sombre, les surfaces de l'interface passent en sombre ; le fond de page d'un thème clair est assombri dans sa
propre teinte (calculé, `src/themes/scheme.ts`) ; un thème déjà sombre (Espace) et le **plateau** (sols, grille,
sprites) ne changent jamais.
Réglages en onglets : **Général** (langue, apparence, son, vitesse, tout débloquer), **Thèmes** (thème du joueur,
mods), **Sauvegarde** (export/import, effacer la progression, version hors ligne).
