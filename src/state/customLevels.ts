import { useCallback, useEffect, useState } from 'react'
import { normalizeLevel } from '../engine/levelEdit'
import type { Level } from '../engine/types'

const KEY = 'riddle-waddle:levels'

function load(): Level[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(raw) ? raw.map(normalizeLevel).filter((l): l is Level => !!l) : []
  } catch {
    return []
  }
}

function save(levels: Level[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(levels))
  } catch {
    /* storage unavailable */
  }
}

const listeners = new Set<(l: Level[]) => void>()
let cache: Level[] | null = null

/** "My levels", made with the designer and kept in this browser. */
export function useCustomLevels() {
  const [levels, setLevels] = useState<Level[]>(() => (cache ??= load()))

  useEffect(() => {
    listeners.add(setLevels)
    return () => {
      listeners.delete(setLevels)
    }
  }, [])

  const commit = useCallback((next: Level[]) => {
    cache = next
    save(next)
    listeners.forEach((l) => l(next))
  }, [])

  const upsert = useCallback(
    (level: Level) => {
      const list = cache ?? load()
      const i = list.findIndex((l) => l.id === level.id)
      commit(i >= 0 ? list.map((l) => (l.id === level.id ? level : l)) : [...list, level])
    },
    [commit],
  )

  const remove = useCallback((id: string) => commit((cache ?? load()).filter((l) => l.id !== id)), [commit])

  return { levels, upsert, remove }
}
