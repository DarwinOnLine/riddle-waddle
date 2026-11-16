import { useEffect, useState } from 'react'
import type { Appearance } from '../state/storage'
import type { ThemeColors } from './types'

export type Scheme = 'light' | 'dark'

const DARK_QUERY = '(prefers-color-scheme: dark)'
const NIGHT = '#0b1220'
const WHITE = '#ffffff'

const media = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(DARK_QUERY) : null)

/** Resolves the user's choice ("system" follows the OS, live). */
export function useScheme(appearance: Appearance): Scheme {
  const [systemDark, setSystemDark] = useState(() => media()?.matches ?? false)
  useEffect(() => {
    const mq = media()
    if (!mq?.addEventListener) return
    const onChange = () => setSystemDark(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  if (appearance === 'system') return systemDark ? 'dark' : 'light'
  return appearance
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))

/** Mixes `a` toward `b` by `t` (0 = a, 1 = b). Hex #rrggbb only (themes and mods are validated as such). */
export function mix(a: string, b: string, t: number): string {
  const [x, y] = [rgb(a), rgb(b)]
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`
}

/** WCAG relative luminance, 0 (black) to 1 (white). */
export function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export interface PageColors {
  bg: string
  bg2: string
  ink: string
  /** False when the theme's own CSS background must be dropped (light theme shown in dark mode). */
  keepBackground: boolean
  /** The page behind the UI is dark (dark theme, or any theme in dark mode). */
  dark: boolean
}

/**
 * Page colors around the board for a scheme. A light theme in dark mode gets a night version of its own hue;
 * a dark theme (espace) is left as designed. Board colors (floor, grid, sprites) never change.
 */
export function pageColors(c: ThemeColors, scheme: Scheme): PageColors {
  const darkTheme = luminance(c.bg) < 0.2
  if (scheme === 'light' || darkTheme) return { bg: c.bg, bg2: c.bg2, ink: c.ink, keepBackground: true, dark: darkTheme }
  return {
    bg: mix(c.bg2, NIGHT, 0.72),
    bg2: mix(c.bg2, NIGHT, 0.86),
    ink: mix(c.bg, WHITE, 0.6),
    keepBackground: false,
    dark: true,
  }
}
