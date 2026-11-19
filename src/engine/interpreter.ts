import { key, type Board } from './grid'
import { DELTA, DIRS, type Block, type Condition, type Dir, type Program, type Sensor, type SwitchCase } from './types'

export interface HeroState {
  r: number
  c: number
  dir: Dir
  collected: ReadonlySet<string>
}

export type FrameEvent =
  | 'start'
  | 'move'
  | 'turn'
  | 'collect'
  | 'eat-miss'
  | 'slide'
  | 'teleport'
  | 'sense'
  | 'bump'
  | 'edge'
  | 'fall'

export interface Frame extends HeroState {
  event: FrameEvent
  /** Block being executed (for highlighting). */
  blockId: string | null
  /** Which lane the block belongs to. */
  lane: 'main' | 'fn' | null
  /** Direction of the attempted move (for bump/edge animations). */
  toward?: Dir
}

export type Outcome = 'win' | 'fall' | 'bump' | 'edge' | 'incomplete' | 'notAtGoal' | 'tooLong'

export interface RunResult {
  frames: Frame[]
  outcome: Outcome
  /** Collectibles not picked up (keys "r,c"). */
  remaining: string[]
}

export const MAX_ACTIONS = 400
const MAX_OPS = 3000
const MAX_DEPTH = 40

class Halt extends Error {
  constructor(public outcome: Outcome) {
    super(outcome)
  }
}

const turn = (d: Dir, by: 1 | -1): Dir => DIRS[(DIRS.indexOf(d) + by + 4) % 4]
const opposite = (d: Dir): Dir => turn(turn(d, 1), 1)

export function initialState(board: Board): HeroState {
  return { r: board.start.r, c: board.start.c, dir: board.start.dir, collected: new Set() }
}

export function objectiveMet(board: Board, s: HeroState): boolean {
  if (board.collectibles.some((k) => !s.collected.has(k))) return false
  if (board.hasGoal && board.behaviorAt(s.r, s.c) !== 'goal') return false
  return true
}

export function sense(board: Board, s: HeroState, sensor: Sensor): boolean {
  if (sensor === 'done') return objectiveMet(board, s)
  const [dr, dc] = DELTA[s.dir]
  const r = s.r + dr
  const c = s.c + dc
  const b = board.behaviorAt(r, c)
  switch (sensor) {
    case 'free':
      return b !== null && b !== 'block' && b !== 'hazard'
    case 'obstacle':
      return b === null || b === 'block'
    case 'danger':
      return b === 'hazard'
    case 'item':
      return b === 'collect' && !s.collected.has(key(r, c))
  }
}

export function test(board: Board, s: HeroState, c: Condition): boolean {
  const a = sense(board, s, c.cond) !== !!c.not
  if (!c.op || !c.cond2) return a
  const b = sense(board, s, c.cond2) !== !!c.not2
  return c.op === 'and' ? a && b : a || b
}

/** Kind of the tile in front, for "switch": the first of item, danger, obstacle that applies, else free. */
export function frontKind(board: Board, s: HeroState): SwitchCase {
  if (sense(board, s, 'item')) return 'item'
  if (sense(board, s, 'danger')) return 'danger'
  if (sense(board, s, 'obstacle')) return 'obstacle'
  return 'free'
}

/**
 * Executes programs on a board and records every intermediate state as a frame.
 * Also used step by step by the training mode (one action at a time).
 */
export class Runner {
  state: HeroState
  frames: Frame[] = []
  private ops = 0
  private actions = 0
  private lane: 'main' | 'fn' = 'main'

  constructor(
    private board: Board,
    private program: Program = { main: [], fn: [] },
    private eatRule = false,
    state?: HeroState,
  ) {
    this.state = state ?? initialState(board)
    this.push('start', null)
  }

  private push(event: FrameEvent, blockId: string | null, toward?: Dir) {
    this.frames.push({ ...this.state, event, blockId, lane: blockId ? this.lane : null, toward })
  }

  private tick() {
    if (++this.ops > MAX_OPS) throw new Halt('tooLong')
  }

  private action() {
    if (++this.actions > MAX_ACTIONS) throw new Halt('tooLong')
  }

  private collectHere(id: string | null) {
    const k = key(this.state.r, this.state.c)
    if (this.board.behaviorAt(this.state.r, this.state.c) === 'collect' && !this.state.collected.has(k)) {
      this.state = { ...this.state, collected: new Set([...this.state.collected, k]) }
      this.push('collect', id)
      return true
    }
    return false
  }

  /** Moves one cell in `moveDir`, then applies tile effects (collect, slide, teleport). */
  private step(moveDir: Dir, id: string | null) {
    const [dr, dc] = DELTA[moveDir]
    const r = this.state.r + dr
    const c = this.state.c + dc
    const b = this.board.behaviorAt(r, c)
    if (b === null) {
      this.push('edge', id, moveDir)
      throw new Halt('edge')
    }
    if (b === 'block') {
      this.push('bump', id, moveDir)
      throw new Halt('bump')
    }
    this.state = { ...this.state, r, c }
    if (b === 'hazard') {
      this.push('fall', id)
      throw new Halt('fall')
    }
    this.push('move', id)
    this.arrive(moveDir, id)
  }

  private arrive(moveDir: Dir, id: string | null) {
    const b = this.board.behaviorAt(this.state.r, this.state.c)
    if (b === 'collect' && !this.eatRule) this.collectHere(id)
    else if (b === 'teleport') {
      const t = this.board.teleportTarget(this.state.r, this.state.c)
      if (t) {
        this.state = { ...this.state, r: t.r, c: t.c }
        this.push('teleport', id)
      }
    } else if (b === 'slide') {
      // Keep sliding until something stops us: obstacles and edges stop softly, hazards do not.
      const [dr, dc] = DELTA[moveDir]
      const nb = this.board.behaviorAt(this.state.r + dr, this.state.c + dc)
      if (nb === null || nb === 'block') return
      this.action()
      this.state = { ...this.state, r: this.state.r + dr, c: this.state.c + dc }
      if (nb === 'hazard') {
        this.push('fall', id)
        throw new Halt('fall')
      }
      this.push('slide', id)
      this.arrive(moveDir, id)
    }
  }

  /** Executes a single action block (no containers). */
  exec(block: Block, depth = 0) {
    this.tick()
    switch (block.type) {
      case 'move':
        this.action()
        this.state = { ...this.state, dir: block.dir }
        this.step(block.dir, block.id)
        break
      case 'forward':
        this.action()
        this.step(this.state.dir, block.id)
        break
      case 'backward':
        this.action()
        this.step(opposite(this.state.dir), block.id)
        break
      case 'turnLeft':
      case 'turnRight':
        this.action()
        this.state = { ...this.state, dir: turn(this.state.dir, block.type === 'turnLeft' ? -1 : 1) }
        this.push('turn', block.id)
        break
      case 'eat':
        this.action()
        if (!this.collectHere(block.id)) this.push('eat-miss', block.id)
        break
      case 'repeat':
        for (let i = 0; i < block.times; i++) this.run(block.body, depth)
        break
      case 'if': {
        this.push('sense', block.id)
        this.run(test(this.board, this.state, block) ? block.then : block.else, depth)
        break
      }
      case 'switch':
        this.push('sense', block.id)
        this.run(block[frontKind(this.board, this.state)], depth)
        break
      case 'until':
        for (;;) {
          this.tick()
          this.push('sense', block.id)
          if (test(this.board, this.state, block)) break
          this.run(block.body, depth)
        }
        break
      case 'call': {
        if (depth >= MAX_DEPTH) throw new Halt('tooLong')
        const prev = this.lane
        this.push('sense', block.id)
        this.lane = 'fn'
        this.run(this.program.fn, depth + 1)
        this.lane = prev
        break
      }
    }
  }

  private run(blocks: Block[], depth: number) {
    for (const b of blocks) this.exec(b, depth)
  }

  /** Runs the main program to completion and evaluates the objective. */
  runAll(): RunResult {
    let outcome: Outcome
    try {
      this.run(this.program.main, 0)
      outcome = objectiveMet(this.board, this.state)
        ? 'win'
        : this.board.collectibles.some((k) => !this.state.collected.has(k))
          ? 'incomplete'
          : 'notAtGoal'
    } catch (e) {
      if (!(e instanceof Halt)) throw e
      outcome = e.outcome
    }
    return { frames: this.frames, outcome, remaining: this.remaining() }
  }

  /** Training mode: applies one block, returns the outcome if the move ended the attempt. */
  tryAction(block: Block): Outcome | null {
    try {
      this.exec(block)
      return objectiveMet(this.board, this.state) ? 'win' : null
    } catch (e) {
      if (!(e instanceof Halt)) throw e
      return e.outcome
    }
  }

  remaining(): string[] {
    return this.board.collectibles.filter((k) => !this.state.collected.has(k))
  }
}

export const runProgram = (board: Board, program: Program, eatRule = false): RunResult =>
  new Runner(board, program, eatRule).runAll()

/**
 * Index of the frame playback shows after `f`: a slide is shown as one glide (move onto the ice + every slide frame),
 * as in training mode, instead of one stop per cell.
 */
export function nextShownFrame(frames: Frame[], f: number): number {
  let next = f + 1
  while (frames[next + 1]?.event === 'slide') next++
  return next
}
