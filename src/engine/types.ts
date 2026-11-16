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

export type Block =
  | { id: string; type: 'move'; dir: Dir }
  | { id: string; type: 'forward' | 'backward' | 'turnLeft' | 'turnRight' | 'eat' | 'call' }
  | { id: string; type: 'repeat'; times: number; body: Block[] }
  | { id: string; type: 'if'; cond: Sensor; then: Block[]; else: Block[] }
  | { id: string; type: 'until'; cond: Sensor; body: Block[] }

export interface Program {
  main: Block[]
  fn: Block[]
}

export type Localized = Partial<Record<string, string>> & { fr?: string; en?: string }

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
