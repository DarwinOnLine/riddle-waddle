export type Dir = 'up' | 'right' | 'down' | 'left'

export const DIRS: Dir[] = ['up', 'right', 'down', 'left']

export const DELTA: Record<Dir, [number, number]> = {
  up: [-1, 0],
  right: [0, 1],
  down: [1, 0],
  left: [0, -1],
}

/** Built-in tile behaviors. Mods declare new tile types by picking one of them. */
export type Behavior = 'floor' | 'block' | 'hazard' | 'collect' | 'goal' | 'slide' | 'teleport'

export const BEHAVIORS: Behavior[] = ['floor', 'block', 'hazard', 'collect', 'goal', 'slide', 'teleport']

export interface TileType {
  id: string
  behavior: Behavior
}

/** Sensors look at the tile in front of the hero (relative mode), except `done`. */
export type Sensor = 'free' | 'obstacle' | 'danger' | 'item' | 'done'

export const SENSORS: Sensor[] = ['free', 'obstacle', 'danger', 'item', 'done']

export type MoveMode = 'absolute' | 'relative'

/** What a "switch" block looks at: the tile in front, in exactly one of these kinds (first match wins). */
export const SWITCH_CASES = ['item', 'danger', 'obstacle', 'free'] as const
export type SwitchCase = (typeof SWITCH_CASES)[number]

/** Logic operators. Not palette blocks: they are options of a condition, allowed per level like blocks. */
export type LogicOp = 'not' | 'and' | 'or'
export const LOGIC_OPS: LogicOp[] = ['not', 'and', 'or']

export type BlockType =
  | 'move'
  | 'forward'
  | 'backward'
  | 'turnLeft'
  | 'turnRight'
  | 'eat'
  | 'repeat'
  | 'call'
  | 'if'
  | 'until'
  | 'switch'
  | LogicOp

/** A condition: `[not] cond`, optionally combined with `[not2] cond2` by `op`. */
export interface Condition {
  cond: Sensor
  not?: boolean
  op?: 'and' | 'or'
  cond2?: Sensor
  not2?: boolean
}

export type Block =
  | { id: string; type: 'move'; dir: Dir }
  | { id: string; type: 'forward' | 'backward' | 'turnLeft' | 'turnRight' | 'eat' | 'call' }
  | { id: string; type: 'repeat'; times: number; body: Block[] }
  | ({ id: string; type: 'if'; then: Block[]; else: Block[] } & Condition)
  | ({ id: string; type: 'until'; body: Block[] } & Condition)
  | ({ id: string; type: 'switch' } & Record<SwitchCase, Block[]>)

/** Named block lists inside a container block. */
export type Slot = 'body' | 'then' | 'else' | SwitchCase

export const CONTAINER_SLOTS: Partial<Record<Block['type'], readonly Slot[]>> = {
  repeat: ['body'],
  until: ['body'],
  if: ['then', 'else'],
  switch: SWITCH_CASES,
}

/** The block lists of a container, in display order (empty for plain blocks). */
export function childSlots(b: Block): [Slot, Block[]][] {
  const slots = CONTAINER_SLOTS[b.type] ?? []
  return slots.map((s) => [s, (b as unknown as Record<Slot, Block[]>)[s]])
}

export interface Program {
  main: Block[]
  fn: Block[]
}

export type Localized = Partial<Record<string, string>> & { fr?: string; en?: string }

export type Difficulty = 1 | 2 | 3

export interface LevelVariant {
  /** One string per row. See `DEFAULT_LEGEND` for characters. */
  grid: string[]
}

export interface Level {
  id: string
  title: Localized
  hint?: Localized
  mode: MoveMode
  /** Block types offered in the palette. */
  blocks: BlockType[]
  maxBlocks: number
  /** 1 easy, 2 medium, 3 hard (shown on the map and the level card). */
  difficulty?: Difficulty
  rules?: { eat?: boolean }
  /** Extra characters → tile type ids (e.g. mod tiles). */
  legend?: Record<string, string>
  variants: LevelVariant[]
  /** Reference solution, in compact notation (see `notation.ts`). Sets the 3-star threshold. */
  solution: { main: string; fn?: string }
  /** Optional explicit star thresholds: [max blocks for 3 stars, max blocks for 2 stars]. */
  stars?: [number, number]
}

export interface World {
  id: string
  title: Localized
  description?: Localized
  color?: string
  levels: Level[]
}
