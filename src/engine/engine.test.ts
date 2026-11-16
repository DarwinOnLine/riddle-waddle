import { describe, expect, it } from 'vitest'
import { parseVariant } from './grid'
import { runProgram, Runner } from './interpreter'
import { countProgram, parseBlocks, parseProgram, stringifyBlocks } from './notation'
import type { Level } from './types'
import { starsFor, validateLevel } from './validate'

const board = (...grid: string[]) => parseVariant({ grid })
const run = (grid: string[], main: string, fn = '', eat = false) =>
  runProgram(parseVariant({ grid }), parseProgram(main, fn), eat)

describe('notation', () => {
  it('round-trips nested programs', () => {
    const src = 'U 3(R D) ?item(F)(> F) @done(F E) P'
    expect(stringifyBlocks(parseBlocks(src))).toBe(src)
  })

  it('counts containers as one block each', () => {
    expect(countProgram(parseProgram('3(F F) ?free(F)(>)', 'F'))).toBe(1 + 2 + 1 + 2 + 1)
  })

  it('rejects unknown tokens and sensors', () => {
    expect(() => parseBlocks('X')).toThrow()
    expect(() => parseBlocks('?nope(F)')).toThrow()
    expect(() => parseBlocks('3(F')).toThrow()
    expect(() => parseBlocks('F)')).toThrow()
  })
})

describe('grid', () => {
  it('finds start, collectibles, goal and teleports', () => {
    const b = board('>.*', '1#G', '..1')
    expect(b.start).toEqual({ r: 0, c: 0, dir: 'right' })
    expect(b.collectibles).toEqual(['0,2'])
    expect(b.hasGoal).toBe(true)
    expect(b.teleportTarget(1, 0)).toEqual({ r: 2, c: 2 })
  })

  it('rejects broken grids', () => {
    expect(() => board('...')).toThrow(/start/)
    expect(() => board('>>')).toThrow(/Several/)
    expect(() => board('>1')).toThrow(/Teleporter/)
    expect(() => board('>?')).toThrow(/Unknown/)
  })
})

describe('interpreter', () => {
  it('collects all items in absolute mode', () => {
    expect(run(['>.*', '..*'], 'R R D').outcome).toBe('win')
  })

  it('reports the failure kind', () => {
    expect(run(['>~*'], 'R').outcome).toBe('fall')
    expect(run(['>#*'], 'R').outcome).toBe('bump')
    expect(run(['>.*'], 'U').outcome).toBe('edge')
    expect(run(['>.*'], 'R').outcome).toBe('incomplete')
    expect(run(['>.G'], 'R').outcome).toBe('notAtGoal')
  })

  it('turns and moves relatively, backward keeps facing', () => {
    expect(run(['^..', '...', '..*'], '> F F > F F').outcome).toBe('win')
    const r = run(['*>.'], 'B')
    expect(r.outcome).toBe('win')
    expect(r.frames[r.frames.length - 1].dir).toBe('right')
  })

  it('requires eating when the eat rule is on', () => {
    expect(run(['>*'], 'R', '', true).outcome).toBe('incomplete')
    expect(run(['>*'], 'R E', '', true).outcome).toBe('win')
  })

  it('repeats, calls functions and recursion is bounded', () => {
    expect(run(['>...*'], '4(F)').outcome).toBe('win')
    expect(run(['>...*'], 'P P', 'F F').outcome).toBe('win')
    expect(run(['>...*'], 'P', 'P').outcome).toBe('tooLong')
  })

  it('evaluates sensors in front of the hero', () => {
    expect(run(['>..', '..*'], '@obstacle(F) > F').outcome).toBe('win')
    expect(run(['>.~', '.*.'], '@danger(F) > F').outcome).toBe('win')
    expect(run(['>.*'], '@item(F) F').outcome).toBe('win')
    expect(run(['>..', '..*'], '?free(F)(>)  F > F').outcome).toBe('win')
  })

  it('stops infinite loops', () => {
    expect(run(['>.*'], '@done()').outcome).toBe('tooLong')
    expect(run(['>.*'], '@done(> )').outcome).toBe('tooLong')
  })

  it('slides on ice until an obstacle, and falls in hazards', () => {
    const r = run(['>==.#', '....*'], 'R D R')
    expect(r.frames.some((f) => f.event === 'slide')).toBe(true)
    expect(r.outcome).toBe('win')
    expect(run(['>==~'], 'R').outcome).toBe('fall')
  })

  it('teleports between pairs', () => {
    const r = run(['>1.', '...', '.1*'], 'R R')
    expect(r.outcome).toBe('win')
  })

  it('supports step-by-step training actions', () => {
    const b = board('>.*')
    const runner = new Runner(b)
    expect(runner.tryAction(parseBlocks('R')[0])).toBeNull()
    expect(runner.tryAction(parseBlocks('R')[0])).toBe('win')
  })
})

describe('validateLevel', () => {
  const level: Level = {
    id: 't',
    title: { fr: 'Test' },
    mode: 'relative',
    blocks: ['forward', 'turnLeft', 'turnRight', 'until', 'if'],
    maxBlocks: 10,
    variants: [{ grid: ['>..*'] }, { grid: ['>.....*'] }],
    solution: { main: '@done(F)' },
  }

  it('accepts a solution that wins every variant', () => {
    expect(validateLevel(level)).toEqual([])
  })

  it('flags a solution that only wins some variants', () => {
    const issues = validateLevel({ ...level, solution: { main: 'F F F' } })
    expect(issues).toEqual([{ code: 'solution-fails', variant: 1, outcome: 'incomplete' }])
  })

  it('flags forbidden blocks and wrong modes', () => {
    expect(validateLevel({ ...level, solution: { main: '3(F)' } }).map((i) => i.code)).toContain('solution-blocks')
    expect(validateLevel({ ...level, blocks: ['move'] }).map((i) => i.code)).toContain('mode-blocks')
  })

  it('computes stars from the reference solution', () => {
    expect(starsFor(level, 2)).toBe(3)
    expect(starsFor(level, 4)).toBe(2)
    expect(starsFor(level, 5)).toBe(1)
  })
})
