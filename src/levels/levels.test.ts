import { describe, expect, it } from 'vitest'
import { parseVariant } from '../engine/grid'
import type { BlockType } from '../engine/types'
import { validateLevel } from '../engine/validate'
import en from '../i18n/en.json'
import fr from '../i18n/fr.json'
import type { Profile } from '../state/storage'
import { ALL_LEVELS, isUnlocked, newBlocks, WORLDS } from './index'

const MIN_LEVELS_PER_WORLD = 20

/** World (by id) that introduces each block: no level may offer a block before that world. */
const INTRODUCED_IN: Record<BlockType, string> = {
  move: 'decouverte',
  eat: 'decouverte',
  repeat: 'boucles',
  forward: 'orientation',
  backward: 'orientation',
  turnLeft: 'orientation',
  turnRight: 'orientation',
  if: 'conditions',
  until: 'conditions',
  not: 'non',
  and: 'et-ou',
  or: 'et-ou',
  switch: 'selon',
  call: 'fonctions',
}

const worldIndex = (id: string) => WORLDS.findIndex((w) => w.id === id)

/** "La Patinoire", "the ice rink" and "L'escargot" compare as "patinoire", "ice rink" and "escargot". */
const titleKey = (t = '') =>
  t
    .toLowerCase()
    .replace(/^(le|la|les|the)\s+|^l['’]/, '')
    .trim()

describe('bundled levels', () => {
  it('has worlds and unique level ids', () => {
    expect(WORLDS.length).toBeGreaterThan(0)
    const ids = ALL_LEVELS.map((l) => l.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it.each(WORLDS.map((w) => [w.id, w] as const))(
    `world %s has at least ${MIN_LEVELS_PER_WORLD} levels`,
    (_, world) => {
      expect(world.levels.length).toBeGreaterThanOrEqual(MIN_LEVELS_PER_WORLD)
    },
  )

  it('introduces every block in a known world', () => {
    for (const id of new Set(Object.values(INTRODUCED_IN))) expect(worldIndex(id), id).toBeGreaterThanOrEqual(0)
  })

  it.each(['fr', 'en'] as const)('has unique %s titles', (lang) => {
    const seen = new Map<string, string>()
    const duplicates: string[] = []
    for (const l of ALL_LEVELS) {
      const k = titleKey(l.title[lang])
      const first = seen.get(k)
      if (first) duplicates.push(`${l.id} = ${first} (${l.title[lang]})`)
      else seen.set(k, l.id)
    }
    expect(duplicates).toEqual([])
  })

  it.each(
    WORLDS.flatMap((w, wi) => w.levels.map((l) => [l.id, l, wi] as const)),
  )('%s is valid and solved by its reference solution', (_, level, wi) => {
    expect(validateLevel(level)).toEqual([])
    for (const v of level.variants) {
      const b = parseVariant(v, level.legend)
      expect(b.rows).toBeLessThanOrEqual(10)
      expect(b.cols).toBeLessThanOrEqual(10)
    }
    expect(level.title.fr && level.title.en).toBeTruthy()
    expect([1, 2, 3]).toContain(level.difficulty)
    const early = level.blocks.filter((b) => worldIndex(INTRODUCED_IN[b]) > wi)
    expect(early, 'blocks offered before their world').toEqual([])
  })
})

describe('newBlocks', () => {
  const introduced = WORLDS.flatMap((w) => w.levels.flatMap((l) => newBlocks(l.id).map((b) => [b, w.id] as const)))

  it.each(Object.entries(INTRODUCED_IN))('introduces %s once, in world %s', (block, world) => {
    expect(introduced.filter(([b]) => b === block).map(([, w]) => w)).toEqual([world])
  })

  it.each(['fr', 'en'] as const)('has %s intro texts for every introduced block', (lang) => {
    const dict: Record<string, string> = lang === 'fr' ? fr : en
    const missing = introduced.flatMap(([b]) => [`intro.${b}.what`, `intro.${b}.how`]).filter((k) => !dict[k])
    expect(missing).toEqual([])
  })

  it('introduces nothing in custom levels', () => {
    expect(newBlocks('custom-123')).toEqual([])
  })
})

describe('isUnlocked', () => {
  const profile = (won: string[], unlockAll = false): Profile => ({
    id: 'p',
    name: 'Lou',
    avatar: 'banquise',
    color: '#000',
    themeId: 'banquise',
    unlockAll,
    progress: Object.fromEntries(won.map((id) => [id, { stars: 3, best: 1 }])),
  })
  const id = (i: number) => ALL_LEVELS[i].id

  it('opens the first level, then each level once the previous one is won', () => {
    expect(isUnlocked(id(0), profile([]))).toBe(true)
    expect(isUnlocked(id(1), profile([]))).toBe(false)
    expect(isUnlocked(id(1), profile([id(0)]))).toBe(true)
  })

  it('keeps a won level open even when the one before it is not won (levels added later)', () => {
    const p = profile([id(5)])
    expect(isUnlocked(id(5), p)).toBe(true)
    expect(isUnlocked(id(6), p)).toBe(true)
    expect(isUnlocked(id(4), p)).toBe(false)
  })

  it('opens everything in teacher mode, nothing without a profile', () => {
    expect(isUnlocked(id(42), profile([], true))).toBe(true)
    expect(isUnlocked(id(0), null)).toBe(false)
  })
})
