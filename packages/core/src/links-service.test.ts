import { describe, expect, it, vi, type Mock } from 'vitest'
import {
  encodeCache,
  MISS_SENTINEL,
  POSITIVE_TTL,
  NEGATIVE_TTL,
  type CachedLink,
} from './cache-codec'
import { createLink, resolveSlug, uniqueSlug, updateLink, type Db } from './links-service'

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

// Fake db that returns `current` from the initial select and captures the
// values passed to update().set() so we can assert field-preservation logic.
function fakeUpdateDb(current: Record<string, unknown>) {
  const captured: { set?: Record<string, unknown> } = {}
  const db = {
    select: () => ({ from: () => ({ where: () => ({ limit: async () => [current] }) }) }),
    update: () => ({
      set: (values: Record<string, unknown>) => {
        captured.set = values
        return { where: () => ({ returning: async () => [{ ...current, ...values }] }) }
      },
    }),
  } as unknown as Db
  return { db, captured }
}

describe('updateLink expiresAt', () => {
  const base = {
    id: '1',
    slug: 'abc',
    url: 'https://x.com',
    enabled: true,
    expiresAt: new Date('2030-01-01T00:00:00Z'),
    comment: null,
    utm_source: null,
    utm_medium: null,
    utm_campaign: null,
    utm_term: null,
    utm_content: null,
  }

  it('preserves the existing expiry when the field is omitted', async () => {
    const { db, captured } = fakeUpdateDb(base)
    await updateLink(db, { id: '1', url: 'https://x.com/edited' })
    expect(captured.set?.expiresAt).toEqual(base.expiresAt)
  })

  it('clears expiry only when explicitly null', async () => {
    const { db, captured } = fakeUpdateDb(base)
    await updateLink(db, { id: '1', url: 'https://x.com', expiresAt: null })
    expect(captured.set?.expiresAt).toBeNull()
  })

  it('sets a new expiry from a numeric timestamp', async () => {
    const { db, captured } = fakeUpdateDb(base)
    const ts = Date.UTC(2031, 0, 1)
    await updateLink(db, { id: '1', url: 'https://x.com', expiresAt: ts })
    expect(captured.set?.expiresAt).toEqual(new Date(ts))
  })
})

// Fake db whose insert().values().returning() throws a UNIQUE violation on the
// first `fails` attempts, then succeeds — models slug collisions.
function fakeInsertDb(fails = 0) {
  let attempts = 0
  const db = {
    insert: () => ({
      values: (values: Record<string, unknown>) => ({
        returning: async () => {
          attempts += 1
          if (attempts <= fails) {
            throw new Error('D1_ERROR: UNIQUE constraint failed: links.slug')
          }
          return [{ id: 'new', ...values }]
        },
      }),
    }),
  } as unknown as Db
  return { db, getAttempts: () => attempts }
}

describe('createLink', () => {
  it('inserts a provided slug and returns the row', async () => {
    const { db } = fakeInsertDb(0)
    const row = await createLink(db, { slug: 'abc', url: 'https://x.com' })
    expect(row?.slug).toBe('abc')
  })

  it('maps a UNIQUE violation on a provided slug to "Slug already taken" (no retry)', async () => {
    const { db, getAttempts } = fakeInsertDb(1)
    await expect(createLink(db, { slug: 'abc', url: 'https://x.com' })).rejects.toThrow('taken')
    expect(getAttempts()).toBe(1)
  })

  it('rejects reserved and invalid slugs before inserting', async () => {
    await expect(
      createLink(fakeInsertDb(0).db, { slug: 'favicon.ico', url: 'https://x.com' }),
    ).rejects.toThrow('reserved')
    await expect(
      createLink(fakeInsertDb(0).db, { slug: 'has space', url: 'https://x.com' }),
    ).rejects.toThrow('Invalid')
  })

  it('retries an auto-generated slug past random collisions', async () => {
    const { db, getAttempts } = fakeInsertDb(2)
    const row = await createLink(db, { url: 'https://x.com' })
    expect(row?.slug).toMatch(/^[0-9A-Za-z]{6}$/)
    expect(getAttempts()).toBe(3)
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
