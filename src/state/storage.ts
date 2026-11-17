import { detectLang, type Lang } from '../i18n/I18n'

export interface LevelProgress {
  stars: number
  /** Fewest blocks. */
  best: number
  /** Best solving time in ms (absent for levels won before the timer existed). */
  time?: number
}

export interface Profile {
  id: string
  name: string
  /** Theme id whose hero is used as avatar. */
  avatar: string
  color: string
  themeId: string
  unlockAll: boolean
  progress: Record<string, LevelProgress>
}

export type Speed = 'slow' | 'normal' | 'fast'
export type Appearance = 'system' | 'light' | 'dark'

export interface Settings {
  lang: Lang
  muted: boolean
  speed: Speed
  appearance: Appearance
}

export interface SaveData {
  version: 1
  profiles: Profile[]
  activeProfileId: string | null
  settings: Settings
}

export const STORAGE_KEY = 'riddle-waddle:v1'

export const AVATAR_COLORS = ['#ff6b6b', '#ffa94d', '#ffd43b', '#69db7c', '#4dabf7', '#9775fa', '#f783ac']

export const emptySave = (): SaveData => ({
  version: 1,
  profiles: [],
  activeProfileId: null,
  settings: { lang: detectLang(), muted: false, speed: 'normal', appearance: 'system' },
})

/** Storage may throw (private mode, blocked cookies): the game must keep working without it. */
export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return emptySave()
    return normalizeSave(JSON.parse(raw)) ?? emptySave()
  } catch {
    return emptySave()
  }
}

export function writeSave(data: SaveData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
  } catch {
    /* storage unavailable: progress lives in memory only */
  }
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

/** Validates untrusted data (imported files, old saves). Returns null if unusable. */
export function normalizeSave(data: unknown): SaveData | null {
  if (!isObj(data) || data.version !== 1 || !Array.isArray(data.profiles)) return null
  const base = emptySave()
  const s = isObj(data.settings) ? data.settings : {}
  const profiles: Profile[] = data.profiles.filter(isObj).map((p) => ({
    id: String(p.id ?? newProfileId()),
    name: String(p.name ?? '?').slice(0, 24),
    avatar: String(p.avatar ?? 'banquise'),
    color: String(p.color ?? AVATAR_COLORS[0]),
    themeId: String(p.themeId ?? 'banquise'),
    unlockAll: !!p.unlockAll,
    progress: isObj(p.progress)
      ? Object.fromEntries(
          Object.entries(p.progress)
            .filter(([, v]) => isObj(v))
            .map(([k, v]) => {
              const lp = v as Record<string, unknown>
              const time = Number(lp.time)
              return [
                k,
                {
                  stars: Math.min(3, Math.max(0, Number(lp.stars) || 0)),
                  best: Number(lp.best) || 0,
                  ...(Number.isFinite(time) && time > 0 ? { time: Math.round(time) } : {}),
                },
              ]
            }),
        )
      : {},
  }))
  return {
    version: 1,
    profiles,
    activeProfileId:
      typeof data.activeProfileId === 'string' && profiles.some((p) => p.id === data.activeProfileId)
        ? data.activeProfileId
        : null,
    settings: {
      lang: s.lang === 'en' || s.lang === 'fr' ? s.lang : base.settings.lang,
      muted: !!s.muted,
      speed: s.speed === 'slow' || s.speed === 'fast' ? s.speed : 'normal',
      appearance: s.appearance === 'light' || s.appearance === 'dark' ? s.appearance : 'system',
    },
  }
}

export const newProfileId = () => `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
