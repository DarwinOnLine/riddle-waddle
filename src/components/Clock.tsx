import { useEffect, useMemo, useRef, useState } from 'react'

/** "m:ss" — minutes are not capped, a long session reads "12:05". */
export function formatTime(ms: number): string {
  const s = Math.floor(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export interface Stopwatch {
  /** Play time since mount, in ms, not counting time spent with the page hidden. */
  elapsed: () => number
}

/** Refs only: reading the time never re-renders the caller (the `Clock` display ticks on its own). */
export function useStopwatch(): Stopwatch {
  const clock = useRef<{ start: number; hiddenAt: number | null } | null>(null)

  useEffect(() => {
    const now = performance.now()
    // A level opened in a background tab starts paused.
    clock.current = { start: now, hiddenAt: document.hidden ? now : null }
    const onVisibility = () => {
      const c = clock.current!
      if (document.hidden) c.hiddenAt = performance.now()
      else if (c.hiddenAt !== null) {
        c.start += performance.now() - c.hiddenAt
        c.hiddenAt = null
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  return useMemo(
    () => ({
      elapsed: () => {
        const c = clock.current
        return c ? (c.hiddenAt ?? performance.now()) - c.start : 0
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
