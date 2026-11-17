import { START_CHARS, START_CHARS_REV } from './grid'
import { DIRS, type Dir, type Level, type Localized } from './types'
import { ABSOLUTE_BLOCKS, RELATIVE_BLOCKS } from './validate'

export const MIN_SIZE = 3
export const MAX_SIZE = 10

export const isStart = (ch: string) => ch in START_CHARS

/** Writes one character in a grid (immutably). Placing a start removes the previous one. */
export function setCell(grid: string[], r: number, c: number, ch: string): string[] {
  return grid.map((line, i) => {
    let chars = [...line]
    if (isStart(ch)) chars = chars.map((x) => (isStart(x) ? '.' : x))
    if (i === r) chars[c] = ch
    return chars.join('')
  })
}

export function resizeGrid(grid: string[], rows: number, cols: number): string[] {
  const out: string[] = []
  for (let r = 0; r < rows; r++) {
    const chars = [...(grid[r] ?? '')].slice(0, cols)
    while (chars.length < cols) chars.push('.')
    out.push(chars.join(''))
  }
  // Keep a start position on the board.
  if (!out.some((l) => [...l].some(isStart))) out[0] = '>' + out[0].slice(1)
  return out
}

export const rotateStart = (ch: string): string => {
  const dir = START_CHARS[ch] ?? 'left'
  return START_CHARS_REV[DIRS[(DIRS.indexOf(dir) + 1) % 4] as Dir]
}

/** Next free teleporter pair number, or the open one with a single end. */
export function nextTeleport(grid: string[]): string {
  const counts = new Map<string, number>()
  for (const ch of grid.join('')) if (/[1-9]/.test(ch)) counts.set(ch, (counts.get(ch) ?? 0) + 1)
  for (const [ch, n] of counts) if (n === 1) return ch
  for (let i = 1; i <= 9; i++) if (!counts.has(String(i))) return String(i)
  return '9'
}

export const newLevelId = () => `custom-${Date.now().toString(36)}`

export function blankLevel(title: Localized): Level {
  return {
    id: newLevelId(),
    title,
    mode: 'absolute',
    blocks: ['move'],
    maxBlocks: 12,
    difficulty: 2,
    variants: [{ grid: ['.....', '>...*', '.....'] }],
    solution: { main: '' },
  }
}

/** Switching mode keeps only the blocks that still make sense, and the moves of the new mode. */
export function withMode(level: Level, mode: Level['mode']): Level {
  const allowed = mode === 'absolute' ? ABSOLUTE_BLOCKS : RELATIVE_BLOCKS
  const moves = mode === 'absolute' ? ['move'] : ['forward', 'turnLeft', 'turnRight']
  const kept = level.blocks.filter((b) => allowed.includes(b) && !['move', 'forward', 'backward', 'turnLeft', 'turnRight'].includes(b))
  return { ...level, mode, blocks: [...new Set([...moves, ...kept])] as Level['blocks'], solution: { main: '' } }
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

/** Light structural check for imported files (deep checks are done by validateLevel). */
export function normalizeLevel(data: unknown): Level | null {
  if (!isObj(data) || !Array.isArray(data.variants) || !isObj(data.solution)) return null
  const variants = data.variants.filter(
    (v): v is { grid: string[] } => isObj(v) && Array.isArray(v.grid) && v.grid.every((l) => typeof l === 'string'),
  )
  if (!variants.length) return null
  const blocks = Array.isArray(data.blocks) ? data.blocks.filter((b): b is string => typeof b === 'string') : []
  const mode = data.mode === 'relative' ? 'relative' : 'absolute'
  const allowed = mode === 'absolute' ? ABSOLUTE_BLOCKS : RELATIVE_BLOCKS
  return {
    id: typeof data.id === 'string' && data.id ? data.id.slice(0, 60) : newLevelId(),
    title: isObj(data.title) ? (data.title as Localized) : { fr: 'Niveau importé', en: 'Imported level' },
    hint: isObj(data.hint) ? (data.hint as Localized) : undefined,
    mode,
    blocks: blocks.filter((b) => (allowed as string[]).includes(b)) as Level['blocks'],
    maxBlocks: Math.min(99, Math.max(1, Number(data.maxBlocks) || 24)),
    difficulty: [1, 2, 3].includes(Number(data.difficulty)) ? (Number(data.difficulty) as Level['difficulty']) : undefined,
    rules: isObj(data.rules) ? { eat: !!data.rules.eat } : undefined,
    legend: isObj(data.legend) ? (data.legend as Record<string, string>) : undefined,
    variants: variants.map((v) => ({ grid: v.grid.slice(0, MAX_SIZE).map((l) => l.slice(0, MAX_SIZE)) })),
    solution: {
      main: typeof data.solution.main === 'string' ? data.solution.main : '',
      fn: typeof data.solution.fn === 'string' ? data.solution.fn : undefined,
    },
    stars:
      Array.isArray(data.stars) && data.stars.length === 2 ? [Number(data.stars[0]), Number(data.stars[1])] : undefined,
  }
}

/** JSON as it should be committed in levels/ (stable key order, no empty fields). */
export function exportLevel(level: Level): string {
  const out: Record<string, unknown> = { id: level.id, title: level.title }
  if (level.hint && (level.hint.fr || level.hint.en)) out.hint = level.hint
  out.mode = level.mode
  out.blocks = level.blocks
  out.maxBlocks = level.maxBlocks
  if (level.difficulty) out.difficulty = level.difficulty
  if (level.rules?.eat) out.rules = { eat: true }
  if (level.legend && Object.keys(level.legend).length) out.legend = level.legend
  out.variants = level.variants
  out.solution = level.solution.fn ? level.solution : { main: level.solution.main }
  if (level.stars) out.stars = level.stars
  return JSON.stringify(out, null, 2) + '\n'
}
