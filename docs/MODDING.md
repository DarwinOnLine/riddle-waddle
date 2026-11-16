# Créer un thème pour Riddle Waddle

Deux façons d'ajouter un thème :

| | Thème intégré | Mod |
|---|---|---|
| Pour qui | développeur du projet | parent, enseignant, élève |
| Où | dossier `src/themes/<id>/` du dépôt | un fichier `.json` importé dans le jeu (Réglages → Thèmes perso) |
| Vérification | `npm test` (`src/themes/themes.test.ts`) | à l'import (`src/mods/mods.ts` → `parseMod`) |
| Stockage | dans le build | IndexedDB du navigateur (par appareil) |
| Nouveaux types de cases | non | oui |

Un mod peut ne fournir que quelques sprites : les rôles absents reprennent ceux de la Banquise.

## 1. Thème intégré (`src/themes/<id>/`)

`src/themes/index.ts` charge **tous** les fichiers `./*/*.{svg,png,webp}` du dossier comme sprites, avec le nom
de fichier pour rôle, plus `theme.json`. Le dossier contient donc exactement :

```
src/themes/volcan/
  theme.json
  hero.svg  collect.svg  block.svg  hazard.svg  goal.svg  slide.svg  teleport.svg
```

> ⚠️ Un `preview.png` oublié dans ce dossier deviendrait un sprite fantôme « preview ». Le test le refuse.

### `theme.json`

```json
{
  "id": "volcan",
  "name": { "fr": "Volcan", "en": "Volcano" },
  "colors": {
    "bg": "#3b1d1d", "bg2": "#5c2a20",
    "floorA": "#f3e3d3", "floorB": "#e2c7ad", "grid": "#a67c5b",
    "accent": "#e8590c", "ink": "#fff4e6"
  },
  "background": "radial-gradient(circle at 50% 120%, #e8590c 0%, #3b1d1d 100%)",
  "nouns": {
    "fr": { "hero": "le manchot", "item": "œuf", "items": "œufs", "itemGender": "m",
            "hazard": "la lave", "obstacle": "un rocher", "goal": "le nid",
            "action": "Prendre", "fall": "Ouille, ça brûle ! {hero} a marché dans la lave." },
    "en": { "hero": "the penguin", "item": "egg", "items": "eggs",
            "hazard": "the lava", "obstacle": "a rock", "goal": "the nest",
            "action": "Take", "fall": "Ouch, hot! {hero} stepped into the lava." }
  }
}
```

| Champ | Rôle |
|---|---|
| `colors.bg` / `bg2` | fond de page (dégradé) |
| `colors.floorA` / `floorB` | damier du sol : **nettement contrastés** pour compter les cases |
| `colors.grid` | traits de grille, plus foncé que les deux sols |
| `colors.accent` | boutons principaux, onglets |
| `colors.ink` | texte posé **directement sur le fond** (titres). Fond sombre → `ink` clair. Les panneaux gardent leur propre couleur de texte |
| `background` | optionnel : valeur CSS `background` (dégradés uniquement, `url()` refusé dans les mods) |
| `nouns.<lang>.hero` | avec article défini (« le manchot ») |
| `item` / `items` | sans article, singulier / pluriel |
| `itemGender` | `"m"` ou `"f"` (accords : « tous/toutes les… », « entourés/entourées ») |
| `heroGender` | `"m"` (défaut) ou `"f"` (« tombé/tombée ») |
| `hazard`, `goal` | avec article défini ; `goal` doit passer après « jusqu'à » (« la cabane », pas « le terrier ») |
| `obstacle` | avec article indéfini (« un rocher ») |
| `action` | libellé du bloc d'action (défaut : « Ramasser » / « Pick up ») |
| `fall` | phrase de chute, peut contenir `{hero}` et `{hazard}` (défaut : phrase générique) |

### Rôles des sprites

| Fichier | Rôle dans le jeu | Taille dans la case |
|---|---|---|
| `hero.svg` | le personnage programmé, **tourné vers la droite** (le jeu le retourne pour la gauche) | ~80 % |
| `collect.svg` | objet à ramasser ; sert aussi d'icône au bloc d'action et au capteur « objet devant » | ~60 % |
| `block.svg` | obstacle (on s'y cogne) ; icône du capteur « obstacle » | ~90 % |
| `hazard.svg` | danger (on tombe dedans) — **pleine case** | 100 % |
| `goal.svg` | arrivée ; icône du capteur « arrivé » | ~85 % |
| `slide.svg` | sol glissant — **pleine case** | 100 % |
| `teleport.svg` | téléporteur (le numéro de paire est ajouté par le jeu) | ~80 % |

## 2. Règles des sprites (vérifiées par `src/themes/svgCheck.ts`)

Bloquant (le test ou l'import échoue) :

- `viewBox="0 0 100 100"` sur la racine, **sans** `width`/`height` ;
- **pas d'`id`** : plusieurs sprites coexistent dans la page, donc pas de dégradés ni de filtres référencés ;
- pas de `<script>`, `<style>`, `<text>`, `<image>`, `<use>`, `<foreignObject>`, `<a>`, ni d'attribut `on…=` ;
- pas de référence externe (`href`, `url(…)`) ;
- 4 Ko maximum.

Recommandé (relu à l'œil) :

- formes simples (`path`, `circle`, `ellipse`, `rect`, `g`), `fill`/`stroke` en attributs ;
- contours de 2 à 4, dans une teinte sombre du remplissage (jamais noir pur) ;
- lisible à 40 px (taille d'une case sur téléphone) ;
- petite ombre sous les objets posés : `<ellipse … fill="#000" opacity=".15"/>` ;
- `hazard` et `slide` : opaques, avec un **cadre intérieur** (`rect` arrondi, trait 3, teinte sombre du fond) ;
- `slide` : motif **sans direction** (pas de flèches).

## 3. Mod (fichier `.json` importable)

Exemple complet et testé : [`examples/mod-volcan.json`](examples/mod-volcan.json).

```json
{
  "format": "riddle-waddle-theme",
  "id": "volcan",
  "name": { "fr": "Volcan", "en": "Volcano" },
  "colors": { "...": "comme theme.json, tous optionnels" },
  "background": "…optionnel…",
  "nouns": { "fr": { "...": "..." }, "en": { "...": "..." } },
  "sprites": {
    "hero": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 100 100\">…</svg>",
    "collect": "data:image/svg+xml,%3Csvg…"
  },
  "tiles": [
    { "id": "cendres", "behavior": "slide", "name": { "fr": "Cendres glissantes", "en": "Slippery ash" },
      "sprite": "<svg …>…</svg>", "fullTile": true }
  ]
}
```

- `format` est obligatoire ; `id` : minuscules, chiffres, tirets (2 à 31 caractères), différent des thèmes intégrés.
- Chaque sprite est du SVG en texte ou une data URI SVG, soumis aux mêmes règles que ci-dessus.
- **Cases personnalisées** (`tiles`) : `behavior` parmi `floor`, `block`, `hazard`, `collect`, `goal`, `slide`
  (`teleport` est refusé : les paires reposent sur les chiffres de la grille). `fullTile` vaut `true` par défaut
  pour `hazard` et `slide`. En interne l'id devient `<idDuMod>:<idDeLaCase>`.
- Une fois le mod installé, ses cases apparaissent dans les pinceaux du **concepteur** ; le niveau les référence
  via sa `legend` (ex. `"legend": { "a": "volcan:cendres" }`). Un niveau qui utilise la case d'un mod absent la
  traite comme du sol.
- En cas d'erreur, l'import liste chaque problème (sprite trop gros, `id` présent, couleur invalide…).

## 4. Vérifier son thème

Aperçu des 7 rôles sur le sol (ImageMagick) :

```bash
magick -background '<floorA>' hero.svg collect.svg block.svg hazard.svg goal.svg slide.svg teleport.svg \
  -resize 160x160 +append preview.png
```

Puis un **faux plateau** 5×4 à 40 px par case, avec `hazard` et `slide` côte à côte et le damier
`floorA`/`floorB` : on doit pouvoir compter chaque case et repérer le héros d'un coup d'œil.
Enfin, dans le jeu : Réglages → Thème, et un niveau avec eau et glace (Boucles 6 « La patinoire »).

Pour un thème intégré : `npm test` valide les SVG et le `theme.json`.

## 5. Pièges connus

- **Contraste ton sur ton** : lapin blanc sur sol blanc (1,05:1), dino vert sur herbe, pièce sur sable. Le contour
  sombre épais sauve la lisibilité, mais on mesure le contraste et on ajuste le sol.
- **Raccord contre comptage** : une mosaïque sans couture empêche de compter les cases. On met un cadre par case.
- **Flèches sur le sol glissant** : l'enfant lit « ça pousse vers la droite », alors qu'on glisse dans son propre
  sens de marche (`src/engine/interpreter.ts`, `arrive`). On utilise des motifs sans direction.
- **`stroke-width` et `transform`** : un `scale(.85)` réduit aussi l'épaisseur affichée du trait. Un trait épais
  utilisé comme forme (bras, liane) dépasse la limite : on dessine une forme pleine.
- **Accessoires qui débordent** (chapeau, antenne, casque) : on réduit le groupe ou on déplace l'accessoire.
- **Articles et contractions** : « jusqu'à {goal} » avec « le terrier » donne « jusqu'à le terrier ». On choisit un
  nom qui passe (« la cabane »).
- **Genre des objets** : « tous les carottes ». On renseigne `itemGender`.
- **Tout fichier image du dossier d'un thème devient un sprite** (glob de `src/themes/index.ts`).
- **Thème sombre** : `ink` clair pour les titres posés sur le fond ; les panneaux blancs gardent leur texte foncé.
- **Mode sombre du jeu** : rien à fournir. Si `bg` est clair, le jeu dérive en mode sombre un fond nuit de la même
  teinte, avec un texte clair, et **ignore `background`**. Si `bg` est déjà sombre, le thème reste tel quel. Le plateau
  (`floorA`, `floorB`, `grid`, sprites) ne change jamais : vérifie-le sur un fond de page sombre.
