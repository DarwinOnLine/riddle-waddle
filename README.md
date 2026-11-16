# Riddle Waddle 🐧

Jeu de programmation pour enfants (GS → CM2), inspiré de TuxBot : on construit un programme avec des blocs
pour guider le héros sur une grille, ramasser des objets et atteindre l'arrivée.

- 40 niveaux en 5 mondes : Découverte, Boucles, Boussole, Fonctions, Conditions
- Déplacements absolus (flèches) ou relatifs (avancer / tourner), boucles, fonction, si/sinon, répéter jusqu'à
- Thèmes visuels interchangeables, profils joueurs, étoiles, sauvegarde locale
- Français / anglais, tactile (tablette, téléphone) et clavier
- Version hors ligne en **un seul fichier HTML** (double-clic, aucune installation)

Spécification complète : [`docs/SPEC.md`](docs/SPEC.md).

## Démarrer

```bash
npm install
npm run dev        # serveur de dev Vite
npm test           # tests (moteur + validation de tous les niveaux)
npm run lint
npm run build      # dist/ (site) + dist/download/riddle-waddle.html (hors ligne)
npm run serve      # sert dist/ avec npx http-server
```

## Déploiement Vercel

Preset **Vite** par défaut (build `npm run build`, sortie `dist/`). Aucune config serveur : le routage passe
par le hash (`#/play/…`). Le fichier hors ligne est publié dans `dist/download/` et proposé dans les réglages.

## Ajouter un niveau

1. Créer `levels/<NN-monde>/<NN>.json` (format dans `docs/SPEC.md`), avec une solution de référence.
2. `npm test` vérifie que la solution réussit sur toutes les variantes.
3. Commit → Vercel redéploie.

## Structure

```
levels/            niveaux JSON (un dossier par monde, world.json + NN.json)
src/engine/        moteur pur : grille, interpréteur, notation, validation, solveur (testé)
src/themes/<id>/   thèmes : theme.json + un SVG par rôle (hero, collect, block, hazard, goal, slide, teleport)
src/components/    écrans React (profils, carte, jeu, réglages)
src/state/         sauvegarde localStorage (profils, progression, réglages)
src/i18n/          fr.json / en.json
```
