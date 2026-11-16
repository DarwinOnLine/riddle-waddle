import type { Localized } from '../engine/types'

export const SPRITE_ROLES = ['hero', 'collect', 'block', 'hazard', 'goal', 'slide', 'teleport'] as const
export type SpriteRole = (typeof SPRITE_ROLES)[number]

/** Roles whose sprite fills the whole cell (drawn instead of the floor). */
export const FULL_TILE_ROLES = new Set<string>(['hazard', 'slide'])

export interface ThemeNouns {
  /** With definite article ("le manchot"). */
  hero: string
  /** Without article, singular / plural. */
  item: string
  items: string
  /** Grammatical gender of `item` (French agreements: tous/toutes, entourés/entourées). Default "m". */
  itemGender?: 'm' | 'f'
  /** Gender of `hero` (est tombé / tombée). Default "m". */
  heroGender?: 'm' | 'f'
  /** With definite article ("l'eau"). */
  hazard: string
  /** With indefinite article ("un rocher"). */
  obstacle: string
  /** With definite article, must read well after "jusqu'à" ("la cabane", not "le terrier"). */
  goal: string
  /** Label of the action block ("Manger", "Attraper"). Default: generic "pick up". */
  action?: string
  /** Custom fall message, may use {hero} and {hazard}. Default: generic message. */
  fall?: string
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
  /** Optional CSS background for the page (e.g. a starfield made of gradients). */
  background?: string
  nouns: Partial<Record<string, ThemeNouns>>
  /** Sprite URL (asset URL or data URI) per role or tile type id. */
  sprites: Record<string, string>
  builtin: boolean
}
