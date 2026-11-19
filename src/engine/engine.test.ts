import { describe, expect, it } from 'vitest'
import { parseVariant } from './grid'
import { frontKind, initialState, runProgram, Runner, test as testCondition } from './interpreter'
import { countProgram, parseBlocks, parseProgram, stringifyBlocks, usedTypes } from './notation'
import type { Condition, Level } from './types'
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
    expect(starsFor(level, parseProgram('F F'))).toBe(3)
    expect(starsFor(level, parseProgram('F F F F'))).toBe(2)
    expect(starsFor(level, parseProgram('F F F F F'))).toBe(1)
  })

  it('rejects repeat counts the editor cannot build', () => {
    const blocks: Level['blocks'] = [...level.blocks, 'repeat']
    expect(validateLevel({ ...level, blocks, solution: { main: '10(F)' } })).toContainEqual({
      code: 'repeat-range',
      detail: '10',
    })
    expect(validateLevel({ ...level, blocks, solution: { main: '2(1(F))' } })).toContainEqual({
      code: 'repeat-range',
      detail: '1',
    })
  })
})

describe('logic conditions', () => {
  // The hero faces a rock: obstacle is true, free / danger / item are false.
  const b = board('>#')
  const s = initialState(b)
  const check = (c: Condition) => testCondition(b, s, c)

  it('negates with NOT', () => {
    expect(check({ cond: 'free' })).toBe(false)
    expect(check({ cond: 'free', not: true })).toBe(true)
  })

  it('combines two sensors with AND / OR, each side negatable', () => {
    expect(check({ cond: 'obstacle', op: 'and', cond2: 'danger', not2: true })).toBe(true)
    expect(check({ cond: 'obstacle', op: 'and', cond2: 'danger' })).toBe(false)
    expect(check({ cond: 'free', op: 'or', cond2: 'danger' })).toBe(false)
    expect(check({ cond: 'free', op: 'or', cond2: 'obstacle' })).toBe(true)
    expect(check({ cond: 'free', not: true, op: 'and', cond2: 'item', not2: true })).toBe(true)
  })

  it('ignores an operator without a second sensor', () => {
    expect(check({ cond: 'free', op: 'or' })).toBe(false)
    expect(check({ cond: 'obstacle', op: 'and' })).toBe(true)
  })

  it('runs combined conditions from the notation', () => {
    // Walks until it hits a rock OR water: stops in front of whichever comes first.
    const end = (grid: string) => {
      const { frames } = run([grid], '@obstacle|danger(F)')
      return frames[frames.length - 1]
    }
    expect(end('>..~')).toMatchObject({ r: 0, c: 2 })
    expect(end('>.#.')).toMatchObject({ r: 0, c: 1 })
  })
})

describe('switch', () => {
  it('classifies the tile in front, first match wins', () => {
    expect(frontKind(board('>*'), initialState(board('>*')))).toBe('item')
    expect(frontKind(board('>~'), initialState(board('>~')))).toBe('danger')
    expect(frontKind(board('>#'), initialState(board('>#')))).toBe('obstacle')
    expect(frontKind(board('.>'), initialState(board('.>')))).toBe('obstacle')
    expect(frontKind(board('>.'), initialState(board('>.')))).toBe('free')
    expect(frontKind(board('>G'), initialState(board('>G')))).toBe('free')
  })

  it('treats an item already picked up as free', () => {
    const b = board('>*')
    expect(frontKind(b, { ...initialState(b), collected: new Set(['0,1']) })).toBe('free')
  })

  it('runs exactly one branch', () => {
    // The item branch wins over free: the free branch (two steps) would walk off the board.
    expect(run(['>*'], '%[item(F) free(F F)]').outcome).toBe('win')
    expect(run(['>.~*'], '%[danger(>) free(F)] %[danger(F) free(F)]').outcome).toBe('fall')
  })

  it('does nothing in an empty branch', () => {
    expect(run(['>*'], '%[free(F)]').outcome).toBe('incomplete')
    expect(run(['>*'], '%[]').outcome).toBe('incomplete')
  })
})

describe('logic and switch notation', () => {
  it('round-trips NOT / AND / OR on both sides', () => {
    const src = '?!free&!item(F)(>) @done|danger(F) ?obstacle|!done(<)'
    expect(stringifyBlocks(parseBlocks(src))).toBe(src)
  })

  it('round-trips switches in canonical case order, empty cases dropped', () => {
    expect(stringifyBlocks(parseBlocks('%[free(F) item(F E)]'))).toBe('%[item(F E) free(F)]')
    expect(stringifyBlocks(parseBlocks('%[]'))).toBe('%[]')
  })

  it('rejects a case given twice or a sensor that is not a case', () => {
    expect(() => parseBlocks('%[item(F) item(>)]')).toThrow(/twice/)
    expect(() => parseBlocks('%[done(F)]')).toThrow(/not a switch case/)
  })

  it('does not count operators as blocks', () => {
    expect(countProgram(parseProgram('?free&!item(F)(>)'))).toBe(3)
    expect(countProgram(parseProgram('%[item(F E) danger(<)]'))).toBe(4)
  })

  it('reports the operators a program uses', () => {
    expect([...usedTypes(parseBlocks('?free&!item(F)'))]).toEqual(expect.arrayContaining(['if', 'not', 'and']))
    expect([...usedTypes(parseBlocks('@done|danger(F)'))]).not.toContain('not')
    expect([...usedTypes(parseBlocks('%[free(?!free(F))]'))]).toEqual(
      expect.arrayContaining(['switch', 'if', 'not', 'forward']),
    )
  })
})
