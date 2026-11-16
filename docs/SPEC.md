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

~40 niveaux originaux en 4 mondes : Découverte (absolu), Boucles, Fonctions, Conditions (relatif).
Le thème est un choix du joueur, purement visuel.

## Thèmes et mods

Thèmes intégrés : Banquise, Espace, Jungle, Pirates, Ferme. Un **mod** est un fichier `.json` unique
(images en data URI) qui peut fournir sprites, sons, textes et **nouveaux types de cases** basés sur les
comportements existants. Importé depuis le jeu, stocké dans IndexedDB.

### Visuels attendus (par thème)

Format : **SVG** de préférence (sinon PNG 512×512 transparent, < 100 Ko), carré, sans texte,
cartoon plat à contours sombres épais, lisible à 40 px. Nommage `themes/<thème>/<rôle>.svg`.

| Rôle | Contrainte | Banquise | Espace | Jungle | Pirates | Ferme |
|---|---|---|---|---|---|---|
| `hero` | tourné vers la droite, ~80 % | manchot | astronaute | bébé dino | crabe pirate | lapin |
| `collect` | ~60 %, centré, transparent | poisson | étoile | œuf | pièce d'or | carotte |
| `block` | ~90 %, posé au sol | rocher enneigé | astéroïde | rocher moussu | récif | botte de foin |
| `hazard` | pleine case, opaque, raccordable | eau | trou noir | lave | tourbillon | mare |
| `goal` | ~85 %, transparent | igloo | station spatiale | nid | coffre | terrier |
| `slide` | pleine case, raccordable | glace | tapis de gravité | boue | courant | flaque de boue |
| `teleport` | ~80 %, transparent | trou magique | vortex | liane magique | bouteille | chapeau magique |

Global : logo horizontal, icône carrée 512×512, fond de page 16:9 optionnel par thème.

## Joueurs et sauvegarde

Profils multiples par appareil (prénom, avatar, couleur), déblocage linéaire (option « tout débloquer »
pour les enseignants), étoiles, export/import JSON. Stockage : `localStorage` (clé `riddle-waddle:v1`),
mods dans IndexedDB. Pas d'analytics (public mineur).

## Concepteur de niveaux

Peinture des cases, onglets de variantes, mode, blocs autorisés, maximum de blocs, solution de référence
écrite avec l'éditeur du jeu, vérification sur toutes les variantes, solveur BFS pour les niveaux simples.
« Mes niveaux » en localStorage ; export JSON → `levels/` → commit → Vercel redéploie.

## Interface

Responsive jusqu'au téléphone. Ajout de bloc par **tap** (pas de drag & drop, peu fiable sur iPad),
curseur d'insertion type traitement de texte, « ⌫ » efface le bloc avant le curseur.
Modes : entraînement (un bloc = un pas), lancement complet, pas à pas. Sons Web Audio + bouton muet.
FR / EN.
