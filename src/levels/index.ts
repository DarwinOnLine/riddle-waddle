import type { BlockType, Level, World } from '../engine/types'
import type { Profile } from '../state/storage'

type WorldMeta = Omit<World, 'levels'>

const files = import.meta.glob<WorldMeta | Level>('../../levels/*/*.json', { eager: true, import: 'default' })

function buildWorlds(): World[] {
  const byFolder = new Map<string, { meta?: WorldMeta; levels: [string, Level][] }>()
  for (const [path, data] of Object.entries(files)) {
    const [, folder, file] = /levels\/([^/]+)\/([^/]+)\.json$/.exec(path) ?? []
    if (!folder) continue
    const entry = byFolder.get(folder) ?? { levels: [] }
    if (file === 'world') entry.meta = data as WorldMeta
    else entry.levels.push([file, data as Level])
    byFolder.set(folder, entry)
  }
  return [...byFolder.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([folder, { meta, levels }]) => ({
      id: meta?.id ?? folder,
      title: meta?.title ?? { fr: folder },
      description: meta?.description,
      color: meta?.color,
      levels: levels.sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true })).map(([, l]) => l),
    }))
}

export const WORLDS: World[] = buildWorlds()
export const ALL_LEVELS: Level[] = WORLDS.flatMap((w) => w.levels)

export const findLevel = (id: string) => ALL_LEVELS.find((l) => l.id === id) ?? null

export function locateLevel(id: string): { world: World; worldIndex: number; index: number } | null {
  for (let wi = 0; wi < WORLDS.length; wi++) {
    const i = WORLDS[wi].levels.findIndex((l) => l.id === id)
    if (i >= 0) return { world: WORLDS[wi], worldIndex: wi, index: i }
  }
  return null
}

/** Blocks a campaign level offers that no earlier level did: the ones to introduce. None for custom levels. */
export function newBlocks(id: string): BlockType[] {
  const i = ALL_LEVELS.findIndex((l) => l.id === id)
  if (i < 0) return []
  const seen = new Set(ALL_LEVELS.slice(0, i).flatMap((l) => l.blocks))
  return ALL_LEVELS[i].blocks.filter((b) => !seen.has(b))
}

export function nextLevel(id: string): Level | null {
  const i = ALL_LEVELS.findIndex((l) => l.id === id)
  return i >= 0 ? (ALL_LEVELS[i + 1] ?? null) : null
}

/**
 * Levels unlock one after the other, unless the profile has "unlock all".
 * A level already won stays open: levels added later in a world must not lock players out of the next worlds.
 */
export function isUnlocked(id: string, profile: Profile | null): boolean {
  if (!profile) return false
  if (profile.unlockAll || profile.progress[id]) return true
  const i = ALL_LEVELS.findIndex((l) => l.id === id)
  if (i <= 0) return i === 0
  return !!profile.progress[ALL_LEVELS[i - 1].id]
}
