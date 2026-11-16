import { createContext, useContext, useLayoutEffect, useMemo, type ReactNode } from 'react'
import { makeRegistry, type TileRegistry } from '../engine/grid'
import { useI18n } from '../i18n/I18n'
import type { ModTheme } from '../mods/mods'
import { BUILTIN_THEMES, DEFAULT_THEME_ID } from './index'
import { pageColors, type Scheme } from './scheme'
import { FULL_TILE_ROLES, type Theme, type ThemeNouns } from './types'

interface ThemeValue {
  theme: Theme
  themes: Theme[]
  mods: ModTheme[]
  nouns: ThemeNouns
  /** Variables for messages: nouns plus French agreements ({all}, {circled}, {fallen}). */
  vars: Record<string, string>
  /** Sprite for a role or tile id: active theme, then mod tiles, then the default theme. */
  sprite: (role: string) => string | undefined
  isFullTile: (tileId: string) => boolean
  /** Tile behaviors, including tiles declared by installed mods. */
  registry: TileRegistry
  installMod: (m: ModTheme) => Promise<void>
  uninstallMod: (id: string) => Promise<void>
}

const ThemeContext = createContext<ThemeValue | null>(null)

const FALLBACK = BUILTIN_THEMES.find((t) => t.id === DEFAULT_THEME_ID) ?? BUILTIN_THEMES[0]
const NO_MODS: ModTheme[] = []
const noop = async () => {}

export function ThemeProvider({
  themeId,
  scheme = 'light',
  mods = NO_MODS,
  installMod = noop,
  uninstallMod = noop,
  children,
}: {
  themeId: string
  scheme?: Scheme
  mods?: ModTheme[]
  installMod?: (m: ModTheme) => Promise<void>
  uninstallMod?: (id: string) => Promise<void>
  children: ReactNode
}) {
  const { lang } = useI18n()
  const themes = useMemo<Theme[]>(() => [...BUILTIN_THEMES, ...mods], [mods])
  const theme = themes.find((t) => t.id === themeId) ?? FALLBACK

  // Layout effect: colors are applied before the first paint, no flash of the default palette.
  useLayoutEffect(() => {
    const html = document.documentElement
    const root = html.style
    const page = pageColors(theme.colors, scheme)
    for (const [k, v] of Object.entries(theme.colors)) root.setProperty(`--t-${k}`, v)
    // --t-bg/--t-bg2 only paint the page; --t-ink stays the theme's ink (board details), page text uses --page-ink.
    root.setProperty('--t-bg', page.bg)
    root.setProperty('--t-bg2', page.bg2)
    root.setProperty('--page-ink', page.ink)
    if (theme.background && page.keepBackground) root.setProperty('--t-background', theme.background)
    else root.removeProperty('--t-background')
    html.dataset.scheme = scheme
    // Page darkness ≠ UI scheme: Espace keeps a dark page in light mode (white panels on a starfield).
    html.dataset.page = page.dark ? 'dark' : 'light'
  }, [theme, scheme])

  const value = useMemo<ThemeValue>(() => {
    const nouns = theme.nouns[lang] ?? theme.nouns.fr ?? theme.nouns.en ?? FALLBACK.nouns[lang]!
    const fem = nouns.itemGender === 'f'
    const vars: Record<string, string> = {
      hero: nouns.hero,
      item: nouns.item,
      items: nouns.items,
      hazard: nouns.hazard,
      obstacle: nouns.obstacle,
      goal: nouns.goal,
      all: fem ? 'toutes' : 'tous',
      circled: fem ? 'entourées' : 'entourés',
      fallen: nouns.heroGender === 'f' ? 'tombée' : 'tombé',
    }
    const modTiles = mods.flatMap((m) => m.tiles)
    const tileSprites: Record<string, string> = {}
    for (const m of mods) for (const tile of m.tiles) if (m.sprites[tile.id]) tileSprites[tile.id] = m.sprites[tile.id]
    const full = new Set([...FULL_TILE_ROLES, ...modTiles.filter((t) => t.fullTile).map((t) => t.id)])
    return {
      theme,
      themes,
      mods,
      nouns,
      vars,
      sprite: (role) => theme.sprites[role] ?? tileSprites[role] ?? FALLBACK.sprites[role],
      isFullTile: (id) => full.has(id),
      registry: makeRegistry(modTiles),
      installMod,
      uninstallMod,
    }
  }, [theme, themes, mods, lang, installMod, uninstallMod])

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme(): ThemeValue {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error('useTheme outside ThemeProvider')
  return ctx
}
