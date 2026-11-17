import { describe, expect, it } from 'vitest'
import { parseVariant } from '../engine/grid'
import type { BlockType } from '../engine/types'
import { validateLevel } from '../engine/validate'
import { ALL_LEVELS, WORLDS } from './index'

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
