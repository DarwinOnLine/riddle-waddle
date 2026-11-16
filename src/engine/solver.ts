import type { Board } from './grid'
import { initialState, objectiveMet, Runner, type HeroState } from './interpreter'
import { newId } from './notation'
import type { Block, Dir, MoveMode } from './types'

const MAX_STATES = 200_000

function actionsFor(mode: MoveMode, eat: boolean): Block[] {
  const base: Block[] =
    mode === 'absolute'
      ? (['up', 'down', 'left', 'right'] as Dir[]).map((dir) => ({ id: newId(), type: 'move', dir }))
      : (['forward', 'backward', 'turnLeft', 'turnRight'] as const).map((type) => ({ id: newId(), type }))
  return eat ? [...base, { id: newId(), type: 'eat' }] : base
}

const stateKey = (s: HeroState, mode: MoveMode) =>
  `${s.r},${s.c},${mode === 'relative' ? s.dir : ''},${[...s.collected].sort().join(';')}`

/**
 * Breadth-first search for the shortest sequence of plain actions (no loops) that solves a board.
 * Returns null when unsolvable (or too big to explore).
 */
export function solve(board: Board, mode: MoveMode, eat = false): Block[] | null {
  const actions = actionsFor(mode, eat)
  const start = initialState(board)
  if (objectiveMet(board, start)) return []
  const seen = new Set([stateKey(start, mode)])
  let frontier: { state: HeroState; path: Block[] }[] = [{ state: start, path: [] }]

  while (frontier.length && seen.size < MAX_STATES) {
    const next: typeof frontier = []
    for (const { state, path } of frontier) {
      for (const a of actions) {
        const runner = new Runner(board, { main: [], fn: [] }, eat, state)
        const outcome = runner.tryAction(a)
        if (outcome && outcome !== 'win') continue
        const p = [...path, a]
        // Paths share the same action objects: give each step its own id (ids key the editor's blocks).
        if (outcome === 'win') return p.map((b) => ({ ...b, id: newId() }))
        const k = stateKey(runner.state, mode)
        if (seen.has(k)) continue
        seen.add(k)
        next.push({ state: runner.state, path: p })
      }
    }
    frontier = next
  }
  return null
}

/** Same limits as the editor's −/+ buttons. */
const MAX_TIMES = 9
/** Below 3, a loop saves nothing (2 moves = repeat + 1 move) and reads worse for a child. */
const MIN_RUN = 3

const sameAction = (a: Block, b: Block) => a.type === b.type && (a.type !== 'move' || a.dir === (b as typeof a).dir)

/**
 * Folds runs of identical actions into "repeat" blocks: R R R R D D → 4(R) D D.
 * Runs longer than 9 are split (11 × R → 9(R) R R).
 */
export function compressRuns(blocks: Block[]): Block[] {
  const out: Block[] = []
  let i = 0
  while (i < blocks.length) {
    let n = 1
    while (i + n < blocks.length && sameAction(blocks[i], blocks[i + n])) n++
    for (let left = n; left > 0; ) {
      const take = Math.min(left, MAX_TIMES)
      if (take >= MIN_RUN) out.push({ id: newId(), type: 'repeat', times: take, body: [{ ...blocks[i], id: newId() }] })
      else for (let k = 0; k < take; k++) out.push({ ...blocks[i], id: newId() })
      left -= take
    }
    i += n
  }
  return out
}
