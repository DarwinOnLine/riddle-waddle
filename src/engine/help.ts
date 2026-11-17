import { countProgram, parseProgram, usedTypes } from './notation'
import type { Block, BlockType, Level } from './types'

/** Blocks every level offers anyway: naming them gives nothing away. */
const MOVES = new Set<BlockType>(['move', 'forward', 'backward', 'turnLeft', 'turnRight'])

export type HelpStep =
  | { kind: 'blocks'; types: BlockType[] }
  | { kind: 'count'; n: number }
  | { kind: 'first'; block: Block }

/**
 * Hints generated from the reference solution, from vague to precise, so every level has some without authoring:
 * which special blocks it uses, how short it can be, then its first block.
 */
export function helpSteps(level: Level): HelpStep[] {
  let program
  try {
    program = parseProgram(level.solution.main, level.solution.fn)
  } catch {
    return []
  }
  // A designer level may have no solution yet: nothing to hint from.
  if (!program.main.length) return []
  const steps: HelpStep[] = []
  const special = [...new Set([...usedTypes(program.main), ...usedTypes(program.fn)])].filter((t) => !MOVES.has(t))
  if (special.length) steps.push({ kind: 'blocks', types: special })
  steps.push({ kind: 'count', n: countProgram(program) })
  if (program.main[0]) steps.push({ kind: 'first', block: program.main[0] })
  return steps
}
