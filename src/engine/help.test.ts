import { describe, expect, it } from 'vitest'
import { helpSteps } from './help'
import type { Level } from './types'

const level = (main: string, fn = ''): Level => ({
  id: 't',
  title: { fr: 'Test' },
  mode: 'relative',
  blocks: ['forward', 'turnRight', 'repeat', 'call'],
  maxBlocks: 10,
  variants: [{ grid: ['>..*'] }],
  solution: { main, fn },
})

describe('helpSteps', () => {
  it('goes from special blocks to the block count to the first block', () => {
    const steps = helpSteps(level('P 3(F)', 'F >'))
    expect(steps.map((s) => s.kind)).toEqual(['blocks', 'count', 'first'])
    expect(steps[0]).toEqual({ kind: 'blocks', types: ['call', 'repeat'] })
    expect(steps[1]).toEqual({ kind: 'count', n: 5 })
    expect(steps[2]).toMatchObject({ kind: 'first', block: { type: 'call' } })
  })

  it('never names plain moves as special blocks', () => {
    expect(helpSteps(level('F F >')).map((s) => s.kind)).toEqual(['count', 'first'])
  })

  it('gives nothing without a usable solution', () => {
    expect(helpSteps(level(''))).toEqual([])
    expect(helpSteps(level('3(F'))).toEqual([])
  })
})
