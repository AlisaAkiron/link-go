import { describe, expect, it } from 'vitest'
import { generateSlug, isReservedSlug, isValidSlug } from './url'

describe('url utils', () => {
  it('generates a 6-char base62 slug by default', () => {
    expect(generateSlug()).toMatch(/^[0-9A-Za-z]{6}$/)
  })
  it('validates slug shape', () => {
    expect(isValidSlug('Ab_-9')).toBe(true)
    expect(isValidSlug('has space')).toBe(false)
    expect(isValidSlug('')).toBe(false)
  })
  it('reserves only redirect-host paths', () => {
    expect(isReservedSlug('favicon.ico')).toBe(true)
    expect(isReservedSlug('admin')).toBe(false) // no longer reserved
  })
})
