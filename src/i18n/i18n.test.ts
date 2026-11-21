import { describe, expect, it } from 'vitest'
import fr from './fr.json'

/** Theme nouns carry their article ("le manchot", "l'igloo"): "à {hero}" would read "à le manchot". */
const ARTICLE_NOUNS = /(?<!\p{L})(?:à|de) \{(?:hero|goal|hazard|obstacle)\}/iu

describe('French messages', () => {
  it('never put "à" or "de" before a noun that carries its article', () => {
    const bad = Object.entries(fr).filter(([, text]) => ARTICLE_NOUNS.test(text))
    expect(bad).toEqual([])
  })
})
