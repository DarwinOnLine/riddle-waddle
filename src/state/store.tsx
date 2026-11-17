import { createContext, useContext, useEffect, useMemo, useReducer, type ReactNode } from 'react'
import { loadSave, newProfileId, writeSave, type Profile, type SaveData, type Settings } from './storage'

type Action =
  | { type: 'createProfile'; profile: Omit<Profile, 'id' | 'progress' | 'unlockAll'> }
  | { type: 'deleteProfile'; id: string }
  | { type: 'selectProfile'; id: string | null }
  | { type: 'updateProfile'; patch: Partial<Omit<Profile, 'id'>> }
  | { type: 'recordResult'; levelId: string; stars: number; blocks: number; time: number }
  | { type: 'resetProgress' }
  | { type: 'settings'; patch: Partial<Settings> }
  | { type: 'replace'; data: SaveData }

function reducer(state: SaveData, action: Action): SaveData {
  const updateActive = (fn: (p: Profile) => Profile): SaveData => ({
    ...state,
    profiles: state.profiles.map((p) => (p.id === state.activeProfileId ? fn(p) : p)),
  })

  switch (action.type) {
    case 'createProfile': {
      const profile: Profile = { ...action.profile, id: newProfileId(), progress: {}, unlockAll: false }
      return { ...state, profiles: [...state.profiles, profile], activeProfileId: profile.id }
    }
    case 'deleteProfile':
      return {
        ...state,
        profiles: state.profiles.filter((p) => p.id !== action.id),
        activeProfileId: state.activeProfileId === action.id ? null : state.activeProfileId,
      }
    case 'selectProfile':
      return { ...state, activeProfileId: action.id }
    case 'updateProfile':
      return updateActive((p) => ({ ...p, ...action.patch }))
    case 'recordResult':
      return updateActive((p) => {
        const prev = p.progress[action.levelId]
        const next = {
          stars: Math.max(prev?.stars ?? 0, action.stars),
          best: prev?.best ? Math.min(prev.best, action.blocks) : action.blocks,
          time: prev?.time ? Math.min(prev.time, action.time) : action.time,
        }
        return { ...p, progress: { ...p.progress, [action.levelId]: next } }
      })
    case 'resetProgress':
      return updateActive((p) => ({ ...p, progress: {} }))
    case 'settings':
      return { ...state, settings: { ...state.settings, ...action.patch } }
    case 'replace':
      return action.data
  }
}

interface StoreValue {
  state: SaveData
  profile: Profile | null
  dispatch: (a: Action) => void
}

const StoreContext = createContext<StoreValue | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, loadSave)

  useEffect(() => writeSave(state), [state])

  const value = useMemo(
    () => ({ state, dispatch, profile: state.profiles.find((p) => p.id === state.activeProfileId) ?? null }),
    [state],
  )
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useStore(): StoreValue {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error('useStore outside StoreProvider')
  return ctx
}
