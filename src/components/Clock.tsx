import { useEffect, useMemo, useRef, useState } from 'react'

/** "m:ss" — minutes are not capped, a long session reads "12:05". */
export function formatTime(ms: number): string {
  const s = Math.floor(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export interface Stopwatch {
  /** Play time since mount, in ms, not counting time spent with the page hidden or the watch inactive. */
  elapsed: () => number
}

type ClockState = { start: number; pausedAt: number | null }

/** Pauses or resumes the clock to match `stopped`, shifting its start by the paused span. */
function sync(c: ClockState, stopped: boolean) {
  const now = performance.now()
  if (stopped && c.pausedAt === null) c.pausedAt = now
  else if (!stopped && c.pausedAt !== null) {
    c.start += now - c.pausedAt
    c.pausedAt = null
  }
}

/**
 * Refs only: reading the time never re-renders the caller (the `Clock` display ticks on its own).
 * `active: false` holds the clock (e.g. while an explanation covers the level).
 */
export function useStopwatch(active = true): Stopwatch {
  const clock = useRef<ClockState | null>(null)
  const activeRef = useRef(active)

  useEffect(() => {
    const now = performance.now()
    // A level opened in a background tab starts paused.
    clock.current = { start: now, pausedAt: document.hidden || !activeRef.current ? now : null }
    const onVisibility = () => sync(clock.current!, document.hidden || !activeRef.current)
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  useEffect(() => {
    activeRef.current = active
    if (clock.current) sync(clock.current, document.hidden || !active)
  }, [active])

  return useMemo(
    () => ({
      elapsed: () => {
        const c = clock.current
        return c ? (c.pausedAt ?? performance.now()) - c.start : 0
      },
    }),
    [],
  )
}

/** Live display of a stopwatch, or of a fixed time once `frozen` is set. */
export function Clock({ watch, frozen, label }: { watch: Stopwatch; frozen: number | null; label: string }) {
  const [now, setNow] = useState(() => watch.elapsed())

  useEffect(() => {
    if (frozen !== null) return
    const id = setInterval(() => setNow(watch.elapsed()), 250)
    return () => clearInterval(id)
  }, [watch, frozen])

  const ms = frozen ?? now
  return (
    <span className={`count clock ${frozen !== null ? 'frozen' : ''}`} role="timer" aria-label={`${label} ${formatTime(ms)}`}>
      ⏱{' '}
      {/* The UI font has no tabular figures: one fixed-width cell per digit keeps the pill from jittering. */}
      {[...formatTime(ms)].map((c, i) => (
        <span key={i} className={c === ':' ? undefined : 'clock-digit'}>
          {c}
        </span>
      ))}
    </span>
  )
}
