import { makeRegistry, parseVariant, type TileRegistry } from './grid'
import { runProgram, type Outcome } from './interpreter'
import { countProgram, parseProgram, usedTypes } from './notation'
import { childSlots, type Block, type BlockType, type Level, type Program } from './types'

const SHARED_BLOCKS: BlockType[] = ['eat', 'repeat', 'call', 'if', 'until', 'switch', 'not', 'and', 'or']
export const ABSOLUTE_BLOCKS: BlockType[] = ['move', ...SHARED_BLOCKS]
export const RELATIVE_BLOCKS: BlockType[] = ['forward', 'backward', 'turnLeft', 'turnRight', ...SHARED_BLOCKS]

/** Same bounds as the editor's −/+ buttons: a solution must be something a player can build. */
export const MIN_TIMES = 2
export const MAX_TIMES = 9

const badRepeat = (blocks: Block[]): number | null => {
  for (const b of blocks) {
    if (b.type === 'repeat' && (b.times < MIN_TIMES || b.times > MAX_TIMES)) return b.times
    for (const [, list] of childSlots(b)) {
      const n = badRepeat(list)
      if (n !== null) return n
    }
  }
  return null
}

export interface LevelIssue {
  code:
    | 'grid'
    | 'solution-syntax'
    | 'solution-blocks'
    | 'solution-too-long'
    | 'solution-fails'
    | 'no-objective'
    | 'mode-blocks'
    | 'repeat-range'
  variant?: number
  detail?: string
  outcome?: Outcome
}

/** Checks a level is well-formed and that its reference solution wins on every variant. */
export function validateLevel(level: Level, registry: TileRegistry = makeRegistry()): LevelIssue[] {
  const issues: LevelIssue[] = []

  const allowedForMode = level.mode === 'absolute' ? ABSOLUTE_BLOCKS : RELATIVE_BLOCKS
  const wrongMode = level.blocks.filter((b) => !allowedForMode.includes(b))
  if (wrongMode.length) issues.push({ code: 'mode-blocks', detail: wrongMode.join(', ') })

  const boards = level.variants.map((v, i) => {
    try {
      return parseVariant(v, level.legend, registry)
    } catch (e) {
      issues.push({ code: 'grid', variant: i, detail: (e as Error).message })
      return null
    }
  })

  boards.forEach((b, i) => {
    if (b && b.collectibles.length === 0 && !b.hasGoal) issues.push({ code: 'no-objective', variant: i })
  })

  let program: Program
  try {
    program = parseProgram(level.solution.main, level.solution.fn)
  } catch (e) {
    issues.push({ code: 'solution-syntax', detail: (e as Error).message })
    return issues
  }

  const used = new Set([...usedTypes(program.main), ...usedTypes(program.fn)])
  const notAllowed = [...used].filter((t) => !level.blocks.includes(t))
  if (notAllowed.length) issues.push({ code: 'solution-blocks', detail: notAllowed.join(', ') })

  const times = badRepeat(program.main) ?? badRepeat(program.fn)
  if (times !== null) issues.push({ code: 'repeat-range', detail: String(times) })

  const n = countProgram(program)
  if (n > level.maxBlocks) issues.push({ code: 'solution-too-long', detail: `${n} > ${level.maxBlocks}` })

  boards.forEach((b, i) => {
    if (!b) return
    const res = runProgram(b, program, !!level.rules?.eat)
    if (res.outcome !== 'win') issues.push({ code: 'solution-fails', variant: i, outcome: res.outcome })
  })

  return issues
}

/** Star thresholds: [max blocks for 3 stars, max blocks for 2 stars]. */
export function starThresholds(level: Level): [number, number] {
  if (level.stars) return level.stars
  try {
    const par = countProgram(parseProgram(level.solution.main, level.solution.fn))
    return [par, par + 2]
  } catch {
    return [level.maxBlocks, level.maxBlocks]
  }
}

/**
 * Block families a level can be about. Any member stands for its family: a switch is as good as an if,
 * an AND as good as an OR (one rewrites into the other).
 */
export const CONCEPTS: BlockType[][] = [['if', 'switch'], ['not', 'and', 'or'], ['call']]

const programTypes = (p: Program) => new Set([...usedTypes(p.main), ...usedTypes(p.fn)])

/**
 * Concepts the reference solution uses and `program` skips, as the reference's own blocks (for the win message).
 * Loops are left out: repeat and until stand in for each other, and eat is forced by the rules anyway.
 */
export function missingConcepts(level: Level, program: Program): BlockType[] {
  let ref: Program
  try {
    ref = parseProgram(level.solution.main, level.solution.fn)
  } catch {
    return []
  }
  const want = programTypes(ref)
  const have = programTypes(program)
  return CONCEPTS.filter((f) => f.some((t) => want.has(t)) && !f.some((t) => have.has(t))).flatMap((f) =>
    f.filter((t) => want.has(t)),
  )
}

/**
 * 3 stars: as short as the reference AND using the concepts it uses. A shortcut that skips the level's concept
 * (say, a wall-following loop where the level teaches functions) is clever, but stops at 2.
 */
export function starsFor(level: Level, program: Program): 1 | 2 | 3 {
  const [three, two] = starThresholds(level)
  const n = countProgram(program)
  const stars = n <= three ? 3 : n <= two ? 2 : 1
  return stars === 3 && missingConcepts(level, program).length ? 2 : stars
}
