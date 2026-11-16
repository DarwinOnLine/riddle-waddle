import { describe, expect, it } from 'vitest'
import { backspace, insertBlock, laneRef, locate, updateBlock } from './edit'
import { parseVariant } from './grid'
import { parseBlocks, parseProgram, stringifyBlocks } from './notation'
import { solve } from './solver'
import type { Block } from './types'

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
})
