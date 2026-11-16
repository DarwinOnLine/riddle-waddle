/**
 * Constraints every sprite must respect (built-in themes and imported mods).
 * Sprites are inlined many times in the same page: ids would collide, styles would leak,
 * scripts/external references would be a security hole in a shared mod file.
 */
export const MAX_SPRITE_BYTES = 4096

const FORBIDDEN_TAGS = ['script', 'style', 'text', 'image', 'foreignObject', 'use', 'a', 'iframe']

export function checkSvg(svg: string): string[] {
  const issues: string[] = []
  const bytes = new TextEncoder().encode(svg).length
  if (bytes > MAX_SPRITE_BYTES) issues.push(`too big (${bytes} bytes > ${MAX_SPRITE_BYTES})`)
  const root = /<svg\b[^>]*>/i.exec(svg)?.[0]
  if (!root) return [...issues, 'no <svg> root']
  if (!/viewBox\s*=\s*["']0 0 100 100["']/.test(root)) issues.push('viewBox must be "0 0 100 100"')
  if (/\swidth\s*=|\sheight\s*=/.test(root)) issues.push('no width/height on the root (scales with the cell)')
  if (/\sid\s*=/.test(svg)) issues.push('no id attributes (sprites coexist in the page)')
  for (const tag of FORBIDDEN_TAGS) if (new RegExp(`<${tag}\\b`, 'i').test(svg)) issues.push(`forbidden <${tag}>`)
  if (/\son\w+\s*=/i.test(svg)) issues.push('no event handler attributes')
  if (/(xlink:)?href\s*=|url\s*\(/i.test(svg)) issues.push('no external references (href, url())')
  return issues
}

/** Decodes a data URI or raw markup into SVG text, or null if it is not SVG. */
export function svgText(src: string): string | null {
  if (src.trimStart().startsWith('<')) return src
  const m = /^data:image\/svg\+xml(;base64)?,(.*)$/s.exec(src)
  if (!m) return null
  try {
    return m[1] ? atob(m[2]) : decodeURIComponent(m[2])
  } catch {
    return null
  }
}

export const toDataUri = (svg: string) => `data:image/svg+xml,${encodeURIComponent(svg)}`
