import { newId } from './notation'
import type { Block, BlockType, Dir, Program } from './types'

/** Identifies a list of blocks inside a program: a lane, or a slot of a container block. */
export interface ListRef {
  lane: 'main' | 'fn'
  parentId: string | null
  slot: 'body' | 'then' | 'else'
}

export interface Cursor extends ListRef {
  index: number
}

/** Result of an editing operation: the new program and where the cursor goes. */
export interface Edit {
  program: Program
  cursor: Cursor
}

export const laneRef = (lane: 'main' | 'fn'): ListRef => ({ lane, parentId: null, slot: 'body' })

export const sameList = (a: ListRef, b: ListRef) =>
  a.lane === b.lane && a.parentId === b.parentId && a.slot === b.slot

function childList(b: Block, slot: ListRef['slot']): Block[] | null {
  if (b.type === 'repeat' || b.type === 'until') return slot === 'body' ? b.body : null
  if (b.type === 'if') return slot === 'then' ? b.then : slot === 'else' ? b.else : null
  return null
}

export function findBlock(blocks: Block[], id: string): Block | null {
  for (const b of blocks) {
    if (b.id === id) return b
    for (const slot of ['body', 'then', 'else'] as const) {
      const list = childList(b, slot)
      const found = list && findBlock(list, id)
      if (found) return found
    }
  }
  return null
}

export function getList(p: Program, ref: ListRef): Block[] {
  const lane = p[ref.lane]
  if (!ref.parentId) return lane
  const parent = findBlock(lane, ref.parentId)
  return (parent && childList(parent, ref.slot)) ?? []
}

/** Immutably replaces the list designated by `ref`. */
function mapList(blocks: Block[], ref: ListRef, fn: (list: Block[]) => Block[]): Block[] {
  if (!ref.parentId) return fn(blocks)
  return blocks.map((b) => {
    if (b.id === ref.parentId) {
      if ((b.type === 'repeat' || b.type === 'until') && ref.slot === 'body') return { ...b, body: fn(b.body) }
      if (b.type === 'if' && ref.slot === 'then') return { ...b, then: fn(b.then) }
      if (b.type === 'if' && ref.slot === 'else') return { ...b, else: fn(b.else) }
      return b
    }
    if (b.type === 'repeat' || b.type === 'until') return { ...b, body: mapList(b.body, ref, fn) }
    if (b.type === 'if') return { ...b, then: mapList(b.then, ref, fn), else: mapList(b.else, ref, fn) }
    return b
  })
}

const withLane = (p: Program, ref: ListRef, fn: (list: Block[]) => Block[]): Program => ({
  ...p,
  [ref.lane]: mapList(p[ref.lane], ref, fn),
})

export function insertBlock(p: Program, at: Cursor, block: Block): Program {
  return withLane(p, at, (list) => [...list.slice(0, at.index), block, ...list.slice(at.index)])
}

export function removeAt(p: Program, at: ListRef, index: number): Program {
  return withLane(p, at, (list) => list.filter((_, i) => i !== index))
}

export function updateBlock(p: Program, id: string, patch: Partial<Block>): Program {
  const visit = (blocks: Block[]): Block[] =>
    blocks.map((b) => {
      if (b.id === id) return { ...b, ...patch } as Block
      if (b.type === 'repeat' || b.type === 'until') return { ...b, body: visit(b.body) }
      if (b.type === 'if') return { ...b, then: visit(b.then), else: visit(b.else) }
      return b
    })
  return { main: visit(p.main), fn: visit(p.fn) }
}

/** Where a block lives (its list and index), to move the cursor out of a container. */
export function locate(p: Program, id: string): Cursor | null {
  const search = (blocks: Block[], ref: ListRef): Cursor | null => {
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i]
      if (b.id === id) return { ...ref, index: i }
      for (const slot of ['body', 'then', 'else'] as const) {
        const list = childList(b, slot)
        const found = list && search(list, { lane: ref.lane, parentId: b.id, slot })
        if (found) return found
      }
    }
    return null
  }
  return search(p.main, laneRef('main')) ?? search(p.fn, laneRef('fn'))
}

/** Removes a block (and its content), keeping the cursor close to where it was. */
export function removeBlock(p: Program, cur: Cursor, id: string): Edit {
  const where = locate(p, id)
  if (!where) return { program: p, cursor: cur }
  const program = removeAt(p, where, where.index)
  if (cur.parentId && !findBlock(program[cur.lane], cur.parentId)) return { program, cursor: where }
  if (sameList(cur, where) && cur.index > where.index) return { program, cursor: { ...cur, index: cur.index - 1 } }
  return { program, cursor: cur }
}

/**
 * Moves a block within its list. `to` is an insertion index in the list before the move (0..length).
 * The cursor lands right after the moved block, so the child sees where it went.
 */
export function moveBlock(p: Program, ref: ListRef, from: number, to: number): Edit {
  const at = to > from ? to - 1 : to
  const program = withLane(p, ref, (list) => {
    const next = [...list]
    const [b] = next.splice(from, 1)
    next.splice(at, 0, b)
    return next
  })
  return { program, cursor: { ...ref, index: at + 1 } }
}

export const isEmptyContainer =(b: Block) =>
  b.type === 'if' ? !b.then.length && !b.else.length : (b.type === 'repeat' || b.type === 'until') && !b.body.length

/**
 * Backspace semantics: deletes the block before the cursor.
 * At the start of a container slot, deletes the container if it is empty, else moves the cursor out, before it.
 */
export function backspace(p: Program, cur: Cursor): Edit {
  if (cur.index > 0) {
    return { program: removeAt(p, cur, cur.index - 1), cursor: { ...cur, index: cur.index - 1 } }
  }
  if (cur.parentId) {
    const parent = findBlock(p[cur.lane], cur.parentId)
    if (parent && isEmptyContainer(parent)) return removeBlock(p, cur, parent.id)
    const where = locate(p, cur.parentId)
    if (where) return { program: p, cursor: where }
  }
  return { program: p, cursor: cur }
}

/** A fresh block as picked from the palette (containers start empty, with default settings). */
export function makeBlock(type: BlockType, dir?: Dir): Block {
  const id = newId()
  switch (type) {
    case 'move':
      return { id, type, dir: dir ?? 'up' }
    case 'repeat':
      return { id, type, times: 2, body: [] }
    case 'if':
      return { id, type, cond: 'free', then: [], else: [] }
    case 'until':
      return { id, type, cond: 'done', body: [] }
    default:
      return { id, type } as Block
  }
}

/** Inserts at the cursor; a new container takes the cursor inside, ready to be filled. */
export function addBlock(p: Program, cur: Cursor, block: Block): Edit {
  const program = insertBlock(p, cur, block)
  if (block.type === 'repeat' || block.type === 'until') return { program, cursor: { lane: cur.lane, parentId: block.id, slot: 'body', index: 0 } }
  if (block.type === 'if') return { program, cursor: { lane: cur.lane, parentId: block.id, slot: 'then', index: 0 } }
  return { program, cursor: { ...cur, index: cur.index + 1 } }
}

/** Falls back to the end of the main lane if the cursor's list no longer exists. */
export const ensureCursor = (p: Program, c: Cursor): Cursor =>
  !c.parentId || findBlock(p[c.lane], c.parentId) ? c : { ...laneRef('main'), index: p.main.length }

export const isContainer = (b: Block) => b.type === 'repeat' || b.type === 'if' || b.type === 'until'
