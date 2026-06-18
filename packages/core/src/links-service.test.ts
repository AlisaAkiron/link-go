import { describe, expect, it, vi, type Mock } from 'vitest'
import {
  encodeCache,
  MISS_SENTINEL,
  POSITIVE_TTL,
  NEGATIVE_TTL,
  type CachedLink,
} from './cache-codec'
import { resolveSlug, uniqueSlug, type Db } from './links-service'

// createLink/updateLink/toggleLink/deleteLink are thin DB wrappers; their behavior
// (incl. updateLink's stale-slug return) is covered by the console integration smoke pass, not unit-tested here.

function fakeKv(initial: Record<string, string> = {}) {
  const store = new Map(Object.entries(initial))
  return {
    get: vi.fn(async (k: string) => store.get(k) ?? null),
    put: vi.fn(async (k: string, v: string) => void store.set(k, v)),
    delete: vi.fn(async (k: string) => void store.delete(k)),
    store,
  } as unknown as KVNamespace & { store: Map<string, string>; put: Mock }
}

// Minimal stand-in for the drizzle select chain used by the service.
function fakeSelectDb(rows: unknown[]) {
  return {
    select: () => ({ from: () => ({ where: () => ({ limit: async () => rows }) }) }),
  } as unknown as Db
}

const link: CachedLink = { id: '1', url: 'https://x.com', enabled: true, expiresAt: null }

describe('resolveSlug', () => {
  it('returns the cached link on a KV hit without touching the db', async () => {
    const kv = fakeKv({ abc: encodeCache(link) })
    const db = {
      select: () => {
        throw new Error('db should not be queried')
      },
    } as unknown as Db
    expect(await resolveSlug(db, kv, 'abc')).toEqual(link)
  })

  it('returns null immediately on a cached miss sentinel', async () => {
    const kv = fakeKv({ abc: MISS_SENTINEL })
    const db = {
      select: () => {
        throw new Error('db should not be queried')
      },
    } as unknown as Db
    expect(await resolveSlug(db, kv, 'abc')).toBeNull()
  })

  it('falls back to db on KV miss, then populates the positive cache', async () => {
    const kv = fakeKv()
    const db = fakeSelectDb([{ ...link, slug: 'abc', expiresAt: null, comment: null }])
    const result = await resolveSlug(db, kv, 'abc')
    expect(result?.url).toBe('https://x.com')
    expect(kv.put).toHaveBeenCalledWith('abc', expect.any(String), {
      expirationTtl: POSITIVE_TTL,
    })
  })

  it('writes a negative-cache sentinel when the slug is absent', async () => {
    const kv = fakeKv()
    const db = fakeSelectDb([])
    expect(await resolveSlug(db, kv, 'nope')).toBeNull()
    expect(kv.put).toHaveBeenCalledWith('nope', MISS_SENTINEL, {
      expirationTtl: NEGATIVE_TTL,
    })
  })
})

describe('uniqueSlug', () => {
  it('rejects reserved slugs', async () => {
    await expect(uniqueSlug(fakeSelectDb([]), 'favicon.ico')).rejects.toThrow('reserved')
  })
  it('rejects invalid slugs', async () => {
    await expect(uniqueSlug(fakeSelectDb([]), 'has space')).rejects.toThrow('Invalid')
  })
  it('rejects a taken slug', async () => {
    await expect(uniqueSlug(fakeSelectDb([{ id: '1' }]), 'taken')).rejects.toThrow('taken')
  })
})
