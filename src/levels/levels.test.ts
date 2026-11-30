import { describe, expect, it } from 'vitest'
import { parseVariant } from '../engine/grid'
import type { BlockType } from '../engine/types'
import { validateLevel } from '../engine/validate'
import en from '../i18n/en.json'
import fr from '../i18n/fr.json'
import type { Profile } from '../state/storage'
import { ALL_LEVELS, isUnlocked, newBlocks, worldOpenedBy, WORLDS } from './index'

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

  it('opens "Le contraire"\'s next world after 3 of its levels, though it has no easy one', () => {
    const non = WORLDS.findIndex((w) => w.id === 'non')
    const levels = WORLDS[non].levels.map((l) => l.id)
    const next = WORLDS[non + 1].levels[0].id
    expect(isUnlocked(next, profile(levels.slice(0, 2)))).toBe(false)
    expect(isUnlocked(next, profile(levels.slice(0, 3)))).toBe(true)
  })

  it('never makes a world wait for its last level, nor skip a level that introduces a block', () => {
    for (let wi = 0; wi < WORLDS.length - 1; wi++) {
      const levels = WORLDS[wi].levels.map((l) => l.id)
      const next = WORLDS[wi + 1].levels[0].id
      const gate = levels.findIndex((_, i) => isUnlocked(next, profile(levels.slice(0, i + 1))))
      expect(gate, WORLDS[wi].id).toBeGreaterThanOrEqual(0)
      expect(gate, WORLDS[wi].id).toBeLessThan(levels.length - 1)
      levels.forEach((l, i) => {
        if (newBlocks(l).length > 0) expect(i, `${l} introduces a block`).toBeLessThanOrEqual(gate)
      })
    }
  })

  it('names the world a win opens early, and only for the level that opens it', () => {
    const non = WORLDS.findIndex((w) => w.id === 'non')
    const levels = WORLDS[non].levels
    expect(worldOpenedBy(levels[2].id)?.id).toBe(WORLDS[non + 1].id)
    expect(worldOpenedBy(levels[1].id)).toBeNull()
    expect(worldOpenedBy(levels[3].id)).toBeNull()
  })

  it('opens everything in teacher mode, nothing without a profile', () => {
    expect(isUnlocked(id(42), profile([], true))).toBe(true)
    expect(isUnlocked(id(0), null)).toBe(false)
  })
})
