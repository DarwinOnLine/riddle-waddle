import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { checkSvg, svgText } from './svgCheck'
import { SPRITE_ROLES } from './types'

const DIR = fileURLToPath(new URL('.', import.meta.url))
const themes = readdirSync(DIR, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)

const NOUN_KEYS = ['hero', 'item', 'items', 'hazard', 'obstacle', 'goal']

describe('svgCheck', () => {
  it('rejects ids, scripts, external refs and wrong viewBox', () => {
    expect(checkSvg('<svg viewBox="0 0 100 100"><path d="M0 0"/></svg>')).toEqual([])
    expect(checkSvg('<svg viewBox="0 0 24 24"></svg>')).toContain('viewBox must be "0 0 100 100"')
    expect(checkSvg('<svg viewBox="0 0 100 100"><g id="x"/></svg>').join()).toMatch(/id/)
    expect(checkSvg('<svg viewBox="0 0 100 100"><script/></svg>').join()).toMatch(/script/)
    expect(checkSvg('<svg viewBox="0 0 100 100"><rect fill="url(#g)"/></svg>').join()).toMatch(/external/)
    expect(checkSvg('<svg viewBox="0 0 100 100" onload="x()"></svg>').join()).toMatch(/event/)
  })

  it('decodes data URIs', () => {
    expect(svgText('data:image/svg+xml,%3Csvg%3E')).toBe('<svg>')
    expect(svgText('data:image/png;base64,AAAA')).toBeNull()
  })
})

describe.each(themes)('theme %s', (id) => {
  const files = readdirSync(join(DIR, id))

  it('only contains theme.json and the sprite files (any other image becomes a ghost sprite)', () => {
    const allowed = new Set(['theme.json', ...SPRITE_ROLES.map((r) => `${r}.svg`)])
    expect(files.filter((f) => !allowed.has(f))).toEqual([])
  })

  it('has every sprite role, each respecting the SVG rules', () => {
    for (const role of SPRITE_ROLES) {
      expect(files, `missing ${role}.svg`).toContain(`${role}.svg`)
      const svg = svgText(readFileSync(join(DIR, id, `${role}.svg`), 'utf8'))!
      expect(checkSvg(svg), `${id}/${role}.svg`).toEqual([])
    }
  })

  it('has a complete theme.json', () => {
    const meta = JSON.parse(readFileSync(join(DIR, id, 'theme.json'), 'utf8'))
    expect(meta.id).toBe(id)
    expect(meta.name.fr && meta.name.en).toBeTruthy()
    for (const k of ['bg', 'bg2', 'floorA', 'floorB', 'grid', 'accent', 'ink']) expect(meta.colors[k], k).toMatch(/^#[0-9a-f]{6}$/i)
    for (const lang of ['fr', 'en']) for (const k of NOUN_KEYS) expect(meta.nouns[lang]?.[k], `${lang}.${k}`).toBeTruthy()
  })
})
