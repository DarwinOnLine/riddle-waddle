import { describe, expect, it } from 'vitest'
import { addBlock, backspace, insertBlock, laneRef, locate, makeBlock, moveBlock, removeBlock, updateBlock } from './edit'
import { parseVariant } from './grid'
import { countBlocks, parseBlocks, parseProgram, stringifyBlocks } from './notation'
import { compressRuns, solve } from './solver'
import type { Block } from './types'

const ids = (blocks: Block[]): string[] =>
  blocks.flatMap((b) => [b.id, ...ids('body' in b ? b.body : b.type === 'if' ? [...b.then, ...b.else] : [])])

const blk = (src: string): Block => parseBlocks(src)[0]

describe('program editing', () => {
  it('inserts at the cursor, including inside containers', () => {
    let p = parseProgram('F 3()')
    const rep = p.main[1]
    p = insertBlock(p, { ...laneRef('main'), index: 0 }, blk('>'))
    p = insertBlock(p, { lane: 'main', parentId: rep.id, slot: 'body', index: 0 }, blk('F'))
    expect(stringifyBlocks(p.main)).toBe('> F 3(F)')
  })

  it('backspace deletes before the cursor, then removes the emptied container', () => {
    const p = parseProgram('F 3(F)')
    const rep = p.main[1]
    const inside = { lane: 'main' as const, parentId: rep.id, slot: 'body' as const, index: 1 }
    const r1 = backspace(p, inside)
    expect(stringifyBlocks(r1.program.main)).toBe('F 3()')
    const r2 = backspace(r1.program, r1.cursor)
    expect(stringifyBlocks(r2.program.main)).toBe('F')
    expect(r2.cursor).toEqual({ ...laneRef('main'), index: 1 })
  })

  it('backspace at the start of a non-empty container exits it', () => {
    const p = parseProgram('F 3(F)')
    const r = backspace(p, { lane: 'main', parentId: p.main[1].id, slot: 'body', index: 0 })
    expect(stringifyBlocks(r.program.main)).toBe('F 3(F)')
    expect(r.cursor).toEqual({ ...laneRef('main'), index: 1 })
  })

  it('adds a block after the cursor, or enters a new container', () => {
    const p = parseProgram('F')
    const end = { ...laneRef('main'), index: 1 }
    const plain = addBlock(p, end, makeBlock('turnLeft'))
    expect(stringifyBlocks(plain.program.main)).toBe('F <')
    expect(plain.cursor).toEqual({ ...laneRef('main'), index: 2 })

    const rep = makeBlock('repeat')
    const loop = addBlock(p, end, rep)
    expect(stringifyBlocks(loop.program.main)).toBe('F 2()')
    expect(loop.cursor).toEqual({ lane: 'main', parentId: rep.id, slot: 'body', index: 0 })

    const cond = makeBlock('if')
    expect(addBlock(p, end, cond).cursor).toEqual({ lane: 'main', parentId: cond.id, slot: 'then', index: 0 })
  })

  it('moves a block forward or backward within its list, cursor after it', () => {
    const p = parseProgram('F F < F')
    const back = moveBlock(p, laneRef('main'), 3, 2)
    expect(stringifyBlocks(back.program.main)).toBe('F F F <')
    expect(back.cursor).toEqual({ ...laneRef('main'), index: 3 })

    const fwd = moveBlock(p, laneRef('main'), 0, 3)
    expect(stringifyBlocks(fwd.program.main)).toBe('F < F F')
    expect(fwd.cursor).toEqual({ ...laneRef('main'), index: 3 })
  })

  it('moves a block inside a container without touching the rest', () => {
    const p = parseProgram('U 3(R D L)')
    const rep = p.main[1]
    const r = moveBlock(p, { lane: 'main', parentId: rep.id, slot: 'body' }, 2, 0)
    expect(stringifyBlocks(r.program.main)).toBe('U 3(L R D)')
    expect(r.cursor).toEqual({ lane: 'main', parentId: rep.id, slot: 'body', index: 1 })
  })

  it('removes a container with its content and keeps the cursor nearby', () => {
    const p = parseProgram('F 3(F 2(<)) F')
    const outer = p.main[1] as Extract<Block, { type: 'repeat' }>
    const inner = outer.body[1]

    // Cursor inside the removed container (even nested deeper): back to where it stood.
    const fromInside = removeBlock(p, { lane: 'main', parentId: inner.id, slot: 'body', index: 1 }, outer.id)
    expect(stringifyBlocks(fromInside.program.main)).toBe('F F')
    expect(fromInside.cursor).toEqual({ ...laneRef('main'), index: 1 })

    // Cursor after it in the same list: shifted back by one.
    expect(removeBlock(p, { ...laneRef('main'), index: 3 }, outer.id).cursor).toEqual({ ...laneRef('main'), index: 2 })

    // Cursor before it: unchanged.
    expect(removeBlock(p, { ...laneRef('main'), index: 1 }, outer.id).cursor).toEqual({ ...laneRef('main'), index: 1 })
  })

  it('updates nested blocks and locates them', () => {
    const p = parseProgram('?free(3(F))')
    const inner = (p.main[0] as Extract<Block, { type: 'if' }>).then[0]
    const q = updateBlock(p, inner.id, { times: 5 })
    expect(stringifyBlocks(q.main)).toBe('?free(5(F))')
    expect(locate(q, inner.id)).toMatchObject({ parentId: p.main[0].id, slot: 'then', index: 0 })
  })
})

describe('solver', () => {
  it('finds a shortest absolute path around hazards', () => {
    const b = parseVariant({ grid: ['>~*', '...'] })
    expect(solve(b, 'absolute')!.length).toBe(4)
  })

  it('accounts for turns in relative mode', () => {
    const b = parseVariant({ grid: ['^..', '..*'] })
    expect(solve(b, 'relative')!.length).toBe(4) // B, <, B, B
  })

  it('returns null when unsolvable', () => {
    expect(solve(parseVariant({ grid: ['>~*'] }), 'absolute')).toBeNull()
  })

  // Regression: steps used to share the action objects, hence their ids (duplicated, unremovable blocks in the editor).
  it('gives every step of a solution its own id', () => {
    const sol = solve(parseVariant({ grid: ['>****', '*~~~*', '*~~~*', '*~~~*', '*****'] }), 'absolute')!
    expect(new Set(sol.map((b) => b.id)).size).toBe(sol.length)
  })
})

describe('compressRuns', () => {
  it('folds 3 identical moves or more into a loop, leaves pairs alone', () => {
    expect(stringifyBlocks(compressRuns(parseBlocks('R R R R D D L L L')))).toBe('4(R) D D 3(L)')
  })

  it('compares directions, not just types', () => {
    expect(stringifyBlocks(compressRuns(parseBlocks('R D R')))).toBe('R D R')
  })

  it('splits runs longer than 9', () => {
    expect(stringifyBlocks(compressRuns(parseBlocks('R '.repeat(11))))).toBe('9(R) R R')
    expect(stringifyBlocks(compressRuns(parseBlocks('F '.repeat(12))))).toBe('9(F) 3(F)')
  })

  it('gives every block a fresh id', () => {
    const src = parseBlocks('R R R D')
    const out = ids(compressRuns(src))
    expect(new Set(out).size).toBe(out.length)
    expect(out.some((id) => src.some((b) => b.id === id))).toBe(false)
  })

  it('brings a looping level under its block limit (boucles-03)', () => {
    const sol = solve(parseVariant({ grid: ['>****', '*~~~*', '*~~~*', '*~~~*', '*****'] }), 'absolute')!
    const packed = compressRuns(sol)
    // Either way round the pond: four loops of 4, 4, 4 and 3 moves.
    expect(packed.map((b) => (b.type === 'repeat' ? b.times : 0))).toEqual([4, 4, 4, 3])
    expect(countBlocks(packed)).toBeLessThanOrEqual(8)
  })
})
