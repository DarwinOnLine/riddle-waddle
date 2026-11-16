import { describe, expect, it } from 'vitest'
import { parseMod } from './mods'

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="#f80"/></svg>'

describe('parseMod', () => {
  it('builds a theme from a minimal mod, falling back to default colors and sprites', () => {
    const res = parseMod({ format: 'riddle-waddle-theme', id: 'volcan', name: { fr: 'Volcan' }, sprites: { hero: SVG } })
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.theme.sprites.hero).toMatch(/^data:image\/svg\+xml,/)
    expect(res.theme.colors.floorA).toMatch(/^#/)
    expect(res.theme.builtin).toBe(false)
  })

  it('namespaces custom tiles and infers full tiles', () => {
    const res = parseMod({
      format: 'riddle-waddle-theme',
      id: 'volcan',
      tiles: [{ id: 'magma', behavior: 'hazard', sprite: SVG }],
    })
    expect(res.ok && res.theme.tiles).toEqual([{ id: 'volcan:magma', behavior: 'hazard', fullTile: true, name: { fr: 'magma', en: 'magma' } }])
  })

  it('rejects unsafe or malformed content with readable errors', () => {
    const res = parseMod({
      format: 'riddle-waddle-theme',
      id: 'Bad Id',
      colors: { bg: 'red' },
      sprites: { hero: '<svg viewBox="0 0 100 100"><script>alert(1)</script></svg>', ghost: SVG },
      tiles: [{ id: 'x1', behavior: 'explode', sprite: SVG }],
    })
    expect(res.ok).toBe(false)
    if (res.ok) return
    expect(res.errors.join('\n')).toMatch(/id/)
    expect(res.errors.join('\n')).toMatch(/colors.bg/)
    expect(res.errors.join('\n')).toMatch(/script/)
    expect(res.errors.join('\n')).toMatch(/unknown role/)
    expect(res.errors.join('\n')).toMatch(/behavior/)
  })

  it('refuses to override a built-in theme', () => {
    expect(parseMod({ format: 'riddle-waddle-theme', id: 'banquise' }).ok).toBe(false)
    expect(parseMod({ id: 'x' }).ok).toBe(false)
  })
})

describe('documented example', () => {
  it('docs/examples/mod-volcan.json is a valid mod', async () => {
    const { readFileSync } = await import('node:fs')
    const res = parseMod(JSON.parse(readFileSync('docs/examples/mod-volcan.json', 'utf8')))
    expect(res.ok ? [] : res.errors).toEqual([])
  })
})
