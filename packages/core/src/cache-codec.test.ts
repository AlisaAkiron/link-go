import { describe, expect, it } from 'vitest'
import {
  activeFromCache,
  decodeCache,
  encodeCache,
  MISS_SENTINEL,
  type CachedLink,
} from './cache-codec'

const base: CachedLink = { id: '1', url: 'https://x.com', enabled: true, expiresAt: null }

describe('cache-codec', () => {
  it('round-trips a link', () => {
    expect(decodeCache(encodeCache(base))).toEqual(base)
  })
  it('decodes sentinel to null and KV-miss to undefined', () => {
    expect(decodeCache(MISS_SENTINEL)).toBeNull()
    expect(decodeCache(null)).toBeUndefined()
  })
  it('activeFromCache respects enabled + expiry', () => {
    const now = new Date(1_000_000)
    expect(activeFromCache(base, now)).toBe(true)
    expect(activeFromCache({ ...base, enabled: false }, now)).toBe(false)
    expect(activeFromCache({ ...base, expiresAt: 999_999 }, now)).toBe(false)
    expect(activeFromCache({ ...base, expiresAt: 1_000_001 }, now)).toBe(true)
    expect(activeFromCache({ ...base, expiresAt: 1_000_000 }, now)).toBe(false)
  })
})
