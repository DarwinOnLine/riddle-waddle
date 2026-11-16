import type { Localized } from '../engine/types'

export const SPRITE_ROLES = ['hero', 'collect', 'block', 'hazard', 'goal', 'slide', 'teleport'] as const
export type SpriteRole = (typeof SPRITE_ROLES)[number]

/** Roles whose sprite fills the whole cell (drawn instead of the floor). */
export const FULL_TILE_ROLES = new Set<string>(['hazard', 'slide'])

export interface ThemeNouns {
  hero: string
  item: string
  items: string
  hazard: string
  obstacle: string
  goal: string
}

export interface ThemeColors {
  bg: string
  bg2: string
  floorA: string
  floorB: string
  grid: string
  accent: string
  ink: string
}

export interface Theme {
  id: string
  name: Localized
  colors: ThemeColors
  nouns: Partial<Record<string, ThemeNouns>>
  /** Sprite URL (asset URL or data URI) per role or tile type id. */
  sprites: Record<string, string>
  /** Tile types added by a mod, with their sprites in `sprites`. */
  tiles?: { id: string; behavior: string; fullTile?: boolean }[]
  builtin: boolean
}
