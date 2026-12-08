import { describe, it, expect } from 'vitest'
import { parseHex } from '../lib/hex.js'

describe('parseHex()', () => {
  it('accepts six digits with or without #', () => {
    expect(parseHex('#1A2b3C')).toBe('#1a2b3c')
    expect(parseHex('1a2b3c')).toBe('#1a2b3c')
  })

  it('expands three digits', () => {
    expect(parseHex('#f0a')).toBe('#ff00aa')
  })

  it('ignores surrounding spaces', () => {
    expect(parseHex('  #ffffff ')).toBe('#ffffff')
  })

  it('returns null for a half-typed or invalid colour', () => {
    for (const text of ['', '#', '#ff', '#ffff', '#fffffff', '#gggggg', 'red']) {
      expect(parseHex(text)).toBeNull()
    }
  })
})
