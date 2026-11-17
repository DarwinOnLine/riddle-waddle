import { describe, expect, it } from 'vitest'
import { normalizeSave } from './storage'

const progressOf = (progress: Record<string, unknown>) =>
  normalizeSave({ version: 1, profiles: [{ id: 'p', name: 'Lou', progress }] })?.profiles[0].progress

describe('normalizeSave: best time', () => {
  it('keeps saves from before the timer existed, without a time', () => {
    expect(progressOf({ a: { stars: 3, best: 4 } })).toEqual({ a: { stars: 3, best: 4 } })
  })

  it('keeps a valid time, rounded to the millisecond', () => {
    expect(progressOf({ a: { stars: 2, best: 5, time: 1234.6 } })?.a.time).toBe(1235)
  })

  it.each([0, -5, Infinity, NaN, 'abc', null])('drops an invalid time (%s)', (time) => {
    expect(progressOf({ a: { stars: 1, best: 9, time } })?.a).not.toHaveProperty('time')
  })
})
