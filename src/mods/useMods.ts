import { useCallback, useEffect, useState } from 'react'
import type { ModTheme } from './mods'

// Mods can weigh a few hundred KB: IndexedDB instead of the ~5 MB localStorage shared with saves.
const DB = 'riddle-waddle'
const STORE = 'mods'

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' })
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const req = fn(db.transaction(STORE, mode).objectStore(STORE))
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

const loadAll = (): Promise<ModTheme[]> =>
  tx<ModTheme[]>('readonly', (s) => s.getAll() as IDBRequest<ModTheme[]>).catch(
    () => [], // IndexedDB unavailable (private mode, some file:// setups)
  )

export function useMods() {
  const [mods, setMods] = useState<ModTheme[]>([])

  const reload = useCallback(async () => setMods(await loadAll()), [])

  useEffect(() => {
    let alive = true
    void loadAll().then((m) => alive && setMods(m))
    return () => {
      alive = false
    }
  }, [])

  const install = useCallback(
    async (theme: ModTheme) => {
      await tx('readwrite', (s) => s.put(theme))
      await reload()
    },
    [reload],
  )

  const uninstall = useCallback(
    async (id: string) => {
      await tx('readwrite', (s) => s.delete(id))
      await reload()
    },
    [reload],
  )

  return { mods, install, uninstall }
}
