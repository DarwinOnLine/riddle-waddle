import { BEHAVIORS, type Behavior, type Localized } from '../engine/types'
import { BUILTIN_THEMES, DEFAULT_THEME_ID } from '../themes'
import { checkSvg, svgText, toDataUri } from '../themes/svgCheck'
import { SPRITE_ROLES, type Theme, type ThemeColors, type ThemeNouns } from '../themes/types'

export const MOD_FORMAT = 'riddle-waddle-theme'

export interface ModTile {
  /** Namespaced id used in level legends: "<modId>:<tileId>". */
  id: string
  behavior: Behavior
  fullTile: boolean
  name: Localized
}

export interface ModTheme extends Theme {
  tiles: ModTile[]
}

export type ModResult = { ok: true; theme: ModTheme } | { ok: false; errors: string[] }

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null
const HEX = /^#[0-9a-f]{6}$/i
const SLUG = /^[a-z0-9][a-z0-9-]{1,30}$/

/** Validates an untrusted mod file and turns it into a theme. Every sprite goes through checkSvg. */
export function parseMod(data: unknown): ModResult {
  const errors: string[] = []
  if (!isObj(data) || data.format !== MOD_FORMAT) return { ok: false, errors: [`"format" must be "${MOD_FORMAT}"`] }
  const id = String(data.id ?? '')
  if (!SLUG.test(id)) errors.push('"id": lowercase letters, digits and dashes (2-31 chars)')
  if (BUILTIN_THEMES.some((t) => t.id === id)) errors.push(`"id": "${id}" is a built-in theme`)

  const base = BUILTIN_THEMES.find((t) => t.id === DEFAULT_THEME_ID)!
  const colors = { ...base.colors } as ThemeColors
  if (isObj(data.colors))
    for (const k of Object.keys(colors) as (keyof ThemeColors)[]) {
      const v = data.colors[k]
      if (v === undefined) continue
      if (typeof v === 'string' && HEX.test(v)) colors[k] = v
      else errors.push(`"colors.${k}" must be a #rrggbb color`)
    }

  const nouns: Partial<Record<string, ThemeNouns>> = { ...base.nouns }
  if (isObj(data.nouns))
    for (const [lang, n] of Object.entries(data.nouns)) {
      if (!isObj(n)) continue
      const merged = { ...(base.nouns[lang] ?? base.nouns.fr!) } as unknown as Record<string, string>
      for (const [k, v] of Object.entries(n)) if (typeof v === 'string') merged[k] = v.slice(0, 120)
      nouns[lang] = merged as unknown as ThemeNouns
    }

  const sprites: Record<string, string> = {}
  const addSprite = (key: string, src: unknown) => {
    const svg = typeof src === 'string' ? svgText(src) : null
    if (!svg) return errors.push(`sprite "${key}": must be SVG markup or an SVG data URI`)
    const issues = checkSvg(svg)
    if (issues.length) return errors.push(`sprite "${key}": ${issues.join(', ')}`)
    sprites[key] = toDataUri(svg)
  }
  if (isObj(data.sprites))
    for (const [role, src] of Object.entries(data.sprites)) {
      if (!(SPRITE_ROLES as readonly string[]).includes(role)) errors.push(`sprite "${role}": unknown role`)
      else addSprite(role, src)
    }

  const tiles: ModTile[] = []
  if (Array.isArray(data.tiles))
    data.tiles.forEach((t, i) => {
      if (!isObj(t) || !SLUG.test(String(t.id ?? ''))) return errors.push(`tiles[${i}].id: invalid`)
      // Teleporters are paired by grid digits (1-9): a mod tile cannot take part in a pair.
      const allowed: Behavior[] = BEHAVIORS.filter((b) => b !== 'teleport')
      if (!allowed.includes(t.behavior as Behavior)) return errors.push(`tiles[${i}].behavior: one of ${allowed.join(', ')}`)
      const tileId = `${id}:${t.id}`
      addSprite(tileId, t.sprite)
      tiles.push({
        id: tileId,
        behavior: t.behavior as Behavior,
        fullTile: typeof t.fullTile === 'boolean' ? t.fullTile : ['hazard', 'slide'].includes(String(t.behavior)),
        name: isObj(t.name) ? (t.name as Localized) : { fr: String(t.id), en: String(t.id) },
      })
    })

  if (errors.length) return { ok: false, errors }
  return {
    ok: true,
    theme: {
      id,
      name: isObj(data.name) ? (data.name as Localized) : { fr: id, en: id },
      colors,
      background: typeof data.background === 'string' && !/url\s*\(/i.test(data.background) ? data.background.slice(0, 2000) : undefined,
      nouns,
      sprites,
      tiles,
      builtin: false,
    },
  }
}
