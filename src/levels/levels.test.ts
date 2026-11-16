import { describe, expect, it } from 'vitest'
import { parseVariant } from '../engine/grid'
import { validateLevel } from '../engine/validate'
import { ALL_LEVELS, WORLDS } from './index'

describe('bundled levels', () => {
  it('has worlds and unique level ids', () => {
    expect(WORLDS.length).toBeGreaterThan(0)
    const ids = ALL_LEVELS.map((l) => l.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it.each(ALL_LEVELS.map((l) => [l.id, l] as const))('%s is valid and solved by its reference solution', (_, level) => {
    expect(validateLevel(level)).toEqual([])
    for (const v of level.variants) {
      const b = parseVariant(v, level.legend)
      expect(b.rows).toBeLessThanOrEqual(10)
      expect(b.cols).toBeLessThanOrEqual(10)
    }
    expect(level.title.fr && level.title.en).toBeTruthy()
  })
})
