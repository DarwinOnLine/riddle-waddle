import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react'
import { useI18n } from '../i18n/I18n'
import { BUILTIN_THEMES, DEFAULT_THEME_ID } from './index'
import type { Theme, ThemeNouns } from './types'

interface ThemeValue {
  theme: Theme
  themes: Theme[]
  nouns: ThemeNouns
  /** Sprite for a role or tile id, falling back to the default theme. */
  sprite: (role: string) => string | undefined
}

const ThemeContext = createContext<ThemeValue | null>(null)

const FALLBACK = BUILTIN_THEMES.find((t) => t.id === DEFAULT_THEME_ID) ?? BUILTIN_THEMES[0]

export function ThemeProvider({
  themeId,
  extraThemes = [],
  children,
}: {
  themeId: string
  extraThemes?: Theme[]
  children: ReactNode
}) {
  const { lang } = useI18n()
  const themes = useMemo(() => [...BUILTIN_THEMES, ...extraThemes], [extraThemes])
  const theme = themes.find((t) => t.id === themeId) ?? FALLBACK

  useEffect(() => {
    const root = document.documentElement.style
    for (const [k, v] of Object.entries(theme.colors)) root.setProperty(`--t-${k}`, v)
  }, [theme])

  const value = useMemo<ThemeValue>(() => {
    const nouns = theme.nouns[lang] ?? theme.nouns.fr ?? theme.nouns.en ?? FALLBACK.nouns[lang]!
    return {
      theme,
      themes,
      nouns,
      sprite: (role) => theme.sprites[role] ?? FALLBACK.sprites[role],
    }
  }, [theme, themes, lang])

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme(): ThemeValue {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error('useTheme outside ThemeProvider')
  return ctx
}
