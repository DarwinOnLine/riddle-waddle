import type { Theme } from './types'

type ThemeMeta = Omit<Theme, 'sprites' | 'builtin'>

const metas = import.meta.glob<ThemeMeta>('./*/theme.json', { eager: true, import: 'default' })
const sprites = import.meta.glob<string>('./*/*.{svg,png,webp}', { eager: true, query: '?url', import: 'default' })

const folderOf = (path: string) => path.split('/')[1]

export const BUILTIN_THEMES: Theme[] = Object.entries(metas)
  .map(([path, meta]) => {
    const folder = folderOf(path)
    const own: Record<string, string> = {}
    for (const [p, url] of Object.entries(sprites)) {
      if (folderOf(p) !== folder) continue
      const role = p.split('/')[2].replace(/\.\w+$/, '')
      own[role] = url
    }
    return { ...meta, sprites: own, builtin: true }
  })
  .sort((a, b) => (a.id === 'banquise' ? -1 : b.id === 'banquise' ? 1 : a.id.localeCompare(b.id)))

export const DEFAULT_THEME_ID = 'banquise'
