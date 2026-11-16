import type { Behavior, Dir, Level, LevelVariant, TileType } from './types'

export const BASE_TILES: TileType[] = [
  { id: 'floor', behavior: 'floor' },
  { id: 'block', behavior: 'block' },
  { id: 'hazard', behavior: 'hazard' },
  { id: 'collect', behavior: 'collect' },
  { id: 'goal', behavior: 'goal' },
  { id: 'slide', behavior: 'slide' },
  { id: 'teleport', behavior: 'teleport' },
]

/** Characters every level understands. Digits 1-9 are teleporter pairs. */
export const DEFAULT_LEGEND: Record<string, string> = {
  '.': 'floor',
  '#': 'block',
  '~': 'hazard',
  '*': 'collect',
  G: 'goal',
  '=': 'slide',
}

export const START_CHARS: Record<string, Dir> = { '^': 'up', '>': 'right', v: 'down', '<': 'left' }
export const START_CHARS_REV: Record<Dir, string> = { up: '^', right: '>', down: 'v', left: '<' }

export type TileRegistry = Map<string, TileType>

export function makeRegistry(extra: TileType[] = []): TileRegistry {
  return new Map([...BASE_TILES, ...extra].map((t) => [t.id, t]))
}

export interface Board {
  rows: number
  cols: number
  /** Tile type id per cell. */
  tiles: string[][]
  /** Teleporter pair number per cell (0 = none). */
  teleports: number[][]
  start: { r: number; c: number; dir: Dir }
  behaviorAt: (r: number, c: number) => Behavior | null
  /** All collectible cells as "r,c" keys. */
  collectibles: string[]
  hasGoal: boolean
  /** Destination of a teleporter, or null. */
  teleportTarget: (r: number, c: number) => { r: number; c: number } | null
}

export class GridError extends Error {}

export const key = (r: number, c: number) => `${r},${c}`

export function parseVariant(
  variant: LevelVariant,
  legend: Record<string, string> = {},
  registry: TileRegistry = makeRegistry(),
): Board {
  const fullLegend = { ...DEFAULT_LEGEND, ...legend }
  const rows = variant.grid.length
  const cols = Math.max(0, ...variant.grid.map((r) => [...r].length))
  if (rows === 0 || cols === 0) throw new GridError('Empty grid')

  const tiles: string[][] = []
  const teleports: number[][] = []
  let start: Board['start'] | null = null

  for (let r = 0; r < rows; r++) {
    const chars = [...variant.grid[r]]
    tiles.push([])
    teleports.push([])
    for (let c = 0; c < cols; c++) {
      const ch = chars[c] ?? '.'
      let id = 'floor'
      let tp = 0
      if (ch in START_CHARS) {
        if (start) throw new GridError('Several start positions')
        start = { r, c, dir: START_CHARS[ch] }
      } else if (/[1-9]/.test(ch)) {
        id = 'teleport'
        tp = Number(ch)
      } else if (ch in fullLegend) {
        id = fullLegend[ch]
      } else {
        throw new GridError(`Unknown tile "${ch}" at row ${r + 1}, column ${c + 1}`)
      }
      tiles[r].push(id)
      teleports[r].push(tp)
    }
  }

  if (!start) throw new GridError('No start position')

  const behaviorAt = (r: number, c: number): Behavior | null => {
    if (r < 0 || c < 0 || r >= rows || c >= cols) return null
    return registry.get(tiles[r][c])?.behavior ?? 'floor'
  }

  const collectibles: string[] = []
  let hasGoal = false
  const pairs = new Map<number, { r: number; c: number }[]>()
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const b = behaviorAt(r, c)
      if (b === 'collect') collectibles.push(key(r, c))
      if (b === 'goal') hasGoal = true
      if (b === 'teleport') {
        const n = teleports[r][c] || 1
        teleports[r][c] = n
        pairs.set(n, [...(pairs.get(n) ?? []), { r, c }])
      }
    }
  for (const [n, cells] of pairs)
    if (cells.length !== 2) throw new GridError(`Teleporter ${n} must appear exactly twice`)

  const teleportTarget = (r: number, c: number) => {
    const n = teleports[r]?.[c]
    if (!n) return null
    return pairs.get(n)!.find((p) => p.r !== r || p.c !== c) ?? null
  }

  return { rows, cols, tiles, teleports, start, behaviorAt, collectibles, hasGoal, teleportTarget }
}

export const parseLevel = (level: Level, registry?: TileRegistry): Board[] =>
  level.variants.map((v) => parseVariant(v, level.legend, registry))
