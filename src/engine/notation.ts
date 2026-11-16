import { SENSORS, type Block, type Dir, type Program, type Sensor } from './types'

/*
 * Compact program notation, used for level reference solutions and exports.
 *
 *   U D L R      absolute moves (up, down, left, right)
 *   F B          relative forward / backward
 *   < >          turn left / turn right
 *   E            eat
 *   P            call the function
 *   3(...)       repeat 3 times
 *   ?item(...)(...)  if <sensor> then (...) else (...) — else part optional
 *   @done(...)   repeat until <sensor>
 *
 * Whitespace is ignored. Example: "@done(?free(F)(>))"
 */

let nextId = 0
export const newId = (): string => `b${(nextId++).toString(36)}`

const ABS: Record<string, Dir> = { U: 'up', D: 'down', L: 'left', R: 'right' }
const ABS_REV: Record<Dir, string> = { up: 'U', down: 'D', left: 'L', right: 'R' }
const SIMPLE: Record<string, Block['type']> = {
  F: 'forward',
  B: 'backward',
  '<': 'turnLeft',
  '>': 'turnRight',
  E: 'eat',
  P: 'call',
}
const SIMPLE_REV: Partial<Record<Block['type'], string>> = Object.fromEntries(
  Object.entries(SIMPLE).map(([k, v]) => [v, k]),
)

export class NotationError extends Error {}

export function parseBlocks(src: string): Block[] {
  const s = src.replace(/\s+/g, '')
  let i = 0

  const expect = (ch: string) => {
    if (s[i] !== ch) throw new NotationError(`Expected "${ch}" at ${i} in "${src}"`)
    i++
  }

  const sensor = (): Sensor => {
    const m = /^[a-z]+/.exec(s.slice(i))
    const name = m?.[0] as Sensor | undefined
    if (!name || !SENSORS.includes(name)) throw new NotationError(`Unknown sensor at ${i} in "${src}"`)
    i += name.length
    return name
  }

  const group = (): Block[] => {
    expect('(')
    const body = list()
    expect(')')
    return body
  }

  const list = (): Block[] => {
    const out: Block[] = []
    while (i < s.length && s[i] !== ')') {
      const ch = s[i]
      if (ch in ABS) {
        i++
        out.push({ id: newId(), type: 'move', dir: ABS[ch] })
      } else if (ch in SIMPLE) {
        i++
        out.push({ id: newId(), type: SIMPLE[ch] } as Block)
      } else if (/\d/.test(ch)) {
        const m = /^\d+/.exec(s.slice(i))!
        i += m[0].length
        out.push({ id: newId(), type: 'repeat', times: Number(m[0]), body: group() })
      } else if (ch === '?') {
        i++
        const cond = sensor()
        const then = group()
        const otherwise = s[i] === '(' ? group() : []
        out.push({ id: newId(), type: 'if', cond, then, else: otherwise })
      } else if (ch === '@') {
        i++
        const cond = sensor()
        out.push({ id: newId(), type: 'until', cond, body: group() })
      } else {
        throw new NotationError(`Unexpected "${ch}" at ${i} in "${src}"`)
      }
    }
    return out
  }

  const result = list()
  if (i !== s.length) throw new NotationError(`Unexpected ")" at ${i} in "${src}"`)
  return result
}

export function parseProgram(main: string, fn = ''): Program {
  return { main: parseBlocks(main), fn: parseBlocks(fn) }
}

export function stringifyBlocks(blocks: Block[]): string {
  return blocks
    .map((b) => {
      switch (b.type) {
        case 'move':
          return ABS_REV[b.dir]
        case 'repeat':
          return `${b.times}(${stringifyBlocks(b.body)})`
        case 'if':
          return `?${b.cond}(${stringifyBlocks(b.then)})` + (b.else.length ? `(${stringifyBlocks(b.else)})` : '')
        case 'until':
          return `@${b.cond}(${stringifyBlocks(b.body)})`
        default:
          return SIMPLE_REV[b.type]
      }
    })
    .join(' ')
}

/** Number of blocks, containers included (each container counts as one). */
export function countBlocks(blocks: Block[]): number {
  let n = 0
  for (const b of blocks) {
    n++
    if (b.type === 'repeat' || b.type === 'until') n += countBlocks(b.body)
    else if (b.type === 'if') n += countBlocks(b.then) + countBlocks(b.else)
  }
  return n
}

export const countProgram = (p: Program): number => countBlocks(p.main) + countBlocks(p.fn)

/** Every block type used in a program (to check it against the level palette). */
export function usedTypes(blocks: Block[], acc = new Set<Block['type']>()): Set<Block['type']> {
  for (const b of blocks) {
    acc.add(b.type)
    if (b.type === 'repeat' || b.type === 'until') usedTypes(b.body, acc)
    else if (b.type === 'if') {
      usedTypes(b.then, acc)
      usedTypes(b.else, acc)
    }
  }
  return acc
}
