<p align="center">
  <img src="src/assets/logo.svg" alt="Riddle Waddle" width="420">
</p>

A programming game for kids (ages 5 to 11): build a program out of blocks to guide the hero across a grid,
pick up items and reach the goal. Inspired by TuxBot.

- 180 levels in 9 worlds of 20, grouped by notion: Discovery, Loops, Compass, Conditions, Opposites (NOT), And / Or,
  Switches, Functions, and a final world mixing everything; a difficulty (easy / medium / hard) per level
- Automatic hints generated from each level's reference solution when the player is stuck
- A "New block!" card explains what each block does and how to use it, on the level that introduces it
- Absolute moves (arrows) or relative moves (forward / turn), loops, a function, if/else, repeat until,
  NOT / AND / OR conditions, "depending on what's ahead" (switch)
- 7 interchangeable visual themes + custom themes (mods), player profiles, stars and best time per level, local save
- Built-in level designer (with solver and JSON export)
- Light, dark or system appearance
- French / English, touch (tablet, phone) and keyboard
- Installable app (PWA): home screen icon, full screen, works offline
- Offline version as **a single HTML file** (double-click, nothing to install)

Full specification: [`docs/SPEC.md`](docs/SPEC.md) · Making a theme or a mod: [`docs/MODDING.md`](docs/MODDING.md).

## Getting started

```bash
npm install
npm run dev        # Vite dev server
npm test           # tests (engine + validation of every level)
npm run lint
npm run build      # dist/ (website + PWA) + dist/download/riddle-waddle.html (offline)
npm run serve      # serves dist/ with npx http-server
```

## Deploying to Vercel

Default **Vite** preset (build `npm run build`, output `dist/`). No server config needed: routing goes through
the hash (`#/play/…`). The offline file is published in `dist/download/` and offered in the settings.
Missing paths get `public/404.html` (Vercel serves `404.html` from the output root): a standalone page, so it
inlines everything and only uses absolute URLs.

The link preview image (`public/og-image.png`, referenced by the Open Graph tags in `index.html`) is rendered from
the logo by `scripts/og-image.sh` (ImageMagick + librsvg): re-run it when the logo changes. The tags use the absolute
production URL `https://riddle-waddle.vercel.app/`: update them if the domain changes.

The installed-app icons (`public/icons/`) are rendered from `src/assets/app-icon.svg` by `scripts/app-icons.sh`
(same tools): re-run it when that drawing changes. The favicon (`public/favicon.svg`) is a separate, simpler drawing.

Analytics (PostHog, optional): set `VITE_POSTHOG_KEY` and `VITE_POSTHOG_HOST` in the Vercel project's environment
variables (build-time, a redeploy is needed). Without them, nothing is loaded. The PostHog project is shared with other
apps: filter on the `app = riddle-waddle` property. Uncaught errors and unhandled rejections are sent to PostHog Error
tracking. What is tracked and what never is: `src/analytics.ts`.

## Adding a level

1. Easiest: the **Level designer** (button at the top of the map) → "Export (JSON)".
   Or write `levels/<NN-world>/<NN>.json` by hand (format in `docs/SPEC.md`), with a reference solution.
2. `npm test` checks that the solution succeeds on every variant, that the level has a `difficulty` and a title unique
   in each language, that its world has at least 20 levels, and that it offers no block before the world that introduces it.
3. Commit → Vercel redeploys.

## Structure

```
levels/            JSON levels (one folder per world, world.json + NN.json)
src/engine/        pure engine: grid, interpreter, notation, validation, solver (tested)
src/themes/<id>/   themes: theme.json + one SVG per role (hero, collect, block, hazard, goal, slide, teleport)
src/mods/          custom theme import (validated .json, stored in IndexedDB)
src/components/    React screens (profiles, map, game, settings)
src/state/         localStorage save (profiles, progress, settings)
src/i18n/          fr.json / en.json
```

## Credits

Made by [DarwinOnLine](https://github.com/DarwinOnLine) · Inspired by TuxBot (Primàbord / RUN Mayenne) ·
Font: [Fredoka](https://fonts.google.com/specimen/Fredoka) (SIL Open Font License)

## License

[MIT](LICENSE)
