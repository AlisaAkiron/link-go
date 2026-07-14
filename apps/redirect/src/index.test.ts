import { encodeCache, type CachedLink } from '@link-go/core'
import { describe, expect, it, vi } from 'vitest'
import { app, type Bindings } from './index'

const link: CachedLink = {
  id: '1',
  url: 'https://example.com/p',
  enabled: true,
  expiresAt: null,
  utm_source: 'news',
}

function env(kvData: Record<string, string> = {}) {
  const store = new Map(Object.entries(kvData))
  return {
    APP_HOST: 'alink.moe',
    link_go_db: {} as unknown as D1Database, // never reached on a KV hit
    LINK_CACHE: {
      get: async (k: string) => store.get(k) ?? null,
      put: async (k: string, v: string) => void store.set(k, v),
      delete: async (k: string) => void store.delete(k),
    },
    ANALYTICS: { writeDataPoint: vi.fn() },
  } as unknown as Bindings
}

describe('redirect worker', () => {
  it('302s to the destination with utm + ref on a cache hit', async () => {
    const e = env({ abc: encodeCache(link) })
    const res = await app.request('/abc', {}, e)
    expect(res.status).toBe(302)
    const location = res.headers.get('location')
    expect(location).not.toBeNull()
    const loc = new URL(String(location))
    expect(loc.searchParams.get('utm_source')).toBe('news')
    expect(loc.searchParams.get('ref')).toBe('alink.moe')
    expect(res.headers.get('x-robots-tag')).toBe('noindex')
    expect(e.ANALYTICS?.writeDataPoint).toHaveBeenCalledOnce()
  })

  it('404s for a disabled link', async () => {
    const res = await app.request('/x', {}, env({ x: encodeCache({ ...link, enabled: false }) }))
    expect(res.status).toBe(404)
  })

  it('404s for an enabled but expired link', async () => {
    const res = await app.request('/y', {}, env({ y: encodeCache({ ...link, expiresAt: 1 }) }))
    expect(res.status).toBe(404)
  })

  it('serves the landing at / with the favicon link', async () => {
    const res = await app.request('/', {}, env())
    expect(res.status).toBe(200)
    const html = await res.text()
    expect(html).toContain('Link GO')
    expect(html).toMatch(/<link rel="icon" type="image\/svg\+xml" href="\/logo\.svg"\s*\/?>/)
  })

  it('serves the SVG favicon at /logo.svg', async () => {
    const res = await app.request('/logo.svg', {}, env())
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toContain('image/svg+xml')
    expect(await res.text()).toContain('<svg')
  })

  it('redirects /favicon.ico to /logo.svg', async () => {
    const res = await app.request('/favicon.ico', {}, env())
    expect(res.status).toBe(301)
    expect(res.headers.get('location')).toBe('/logo.svg')
  })

  it('404s an out-of-charset slug before any binding call', async () => {
    // A 600-char slug would blow past KV's 512-byte key limit; the guard must
    // reject it before kv.get is ever called (mock KV wouldn't reproduce the
    // real throw, so we assert the binding is untouched).
    const getSpy = vi.fn(async () => null)
    const e = {
      APP_HOST: 'alink.moe',
      link_go_db: {} as unknown as D1Database,
      LINK_CACHE: { get: getSpy, put: vi.fn(), delete: vi.fn() },
      ANALYTICS: { writeDataPoint: vi.fn() },
    } as unknown as Bindings
    const res = await app.request(`/${'a'.repeat(600)}`, {}, e)
    expect(res.status).toBe(404)
    expect(getSpy).not.toHaveBeenCalled()
  })

  it('404s (never 500) when the slug lookup throws', async () => {
    const e = {
      APP_HOST: 'alink.moe',
      link_go_db: {} as unknown as D1Database,
      LINK_CACHE: {
        get: vi.fn(async () => {
          throw new Error('transient KV/D1 failure')
        }),
        put: vi.fn(),
        delete: vi.fn(),
      },
      ANALYTICS: { writeDataPoint: vi.fn() },
    } as unknown as Bindings
    const res = await app.request('/boom', {}, e)
    expect(res.status).toBe(404)
  })
})
