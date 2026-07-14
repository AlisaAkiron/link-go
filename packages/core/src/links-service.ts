import { desc, eq, sql } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/d1'
import {
  encodeCache,
  decodeCache,
  MISS_SENTINEL,
  NEGATIVE_TTL,
  POSITIVE_TTL,
  type CachedLink,
} from './cache-codec'
import * as schema from './schema'
import { generateSlug, isReservedSlug, isValidSlug } from './url'

export type Db = ReturnType<typeof drizzle<typeof schema>>

export function getDb(d1: D1Database): Db {
  return drizzle(d1, { schema })
}

function toCached(row: typeof schema.links.$inferSelect): CachedLink {
  return {
    id: row.id,
    url: row.url,
    enabled: row.enabled,
    expiresAt: row.expiresAt ? row.expiresAt.getTime() : null,
    utm_source: row.utm_source,
    utm_medium: row.utm_medium,
    utm_campaign: row.utm_campaign,
    utm_term: row.utm_term,
    utm_content: row.utm_content,
  }
}

// Offload a cache-population write. With a waitUntil (Workers execution ctx)
// the write happens after the response is sent; without one it is awaited.
type WaitUntil = (promise: Promise<unknown>) => void

// KV-cached slug lookup: hit -> CachedLink; known-miss / not-found -> null.
// Pass waitUntil from the Worker so KV writes don't block the redirect response.
export async function resolveSlug(
  db: Db,
  kv: KVNamespace,
  slug: string,
  waitUntil?: WaitUntil,
): Promise<CachedLink | null> {
  const persist = (promise: Promise<unknown>) => {
    if (waitUntil) {
      waitUntil(promise)
    } else {
      return promise
    }
  }
  const cached = decodeCache(await kv.get(slug))
  if (cached !== undefined) {
    return cached
  }
  const [row] = await db.select().from(schema.links).where(eq(schema.links.slug, slug)).limit(1)
  if (!row) {
    await persist(kv.put(slug, MISS_SENTINEL, { expirationTtl: NEGATIVE_TTL }))
    return null
  }
  const link = toCached(row)
  await persist(kv.put(slug, encodeCache(link), { expirationTtl: POSITIVE_TTL }))
  return link
}

export async function invalidate(kv: KVNamespace, slug: string): Promise<void> {
  await kv.delete(slug)
}

export interface LinkInput {
  slug?: string
  url: string
  comment?: string
  expiresAt?: number | null
  utm_source?: string
  utm_medium?: string
  utm_campaign?: string
  utm_term?: string
  utm_content?: string
}

export async function uniqueSlug(db: Db, desired?: string): Promise<string> {
  if (desired) {
    if (isReservedSlug(desired)) {
      throw new Error('That slug is reserved')
    }
    if (!isValidSlug(desired)) {
      throw new Error('Invalid slug')
    }
    const [existing] = await db
      .select()
      .from(schema.links)
      .where(eq(schema.links.slug, desired))
      .limit(1)
    if (existing) {
      throw new Error('Slug already taken')
    }
    return desired
  }
  for (let i = 0; i < 5; i++) {
    const candidate = generateSlug()
    const [existing] = await db
      .select()
      .from(schema.links)
      .where(eq(schema.links.slug, candidate))
      .limit(1)
    if (!existing) {
      return candidate
    }
  }
  throw new Error('Could not generate a unique slug')
}

export function listLinks(db: Db, page = 1, size = 20) {
  return db
    .select()
    .from(schema.links)
    .orderBy(desc(schema.links.createdAt))
    .offset((page - 1) * size)
    .limit(size)
}

export async function countLinks(db: Db): Promise<number> {
  const [row] = await db.select({ count: sql<number>`count(*)` }).from(schema.links)
  return Number(row?.count ?? 0)
}

// SQLite/D1 surfaces a unique-index conflict with this message.
function isUniqueViolation(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  return /UNIQUE constraint failed|SQLITE_CONSTRAINT/i.test(message)
}

function insertValues(data: LinkInput, slug: string) {
  return {
    slug,
    url: data.url,
    comment: data.comment || null,
    expiresAt: data.expiresAt ? new Date(data.expiresAt) : null,
    utm_source: data.utm_source || null,
    utm_medium: data.utm_medium || null,
    utm_campaign: data.utm_campaign || null,
    utm_term: data.utm_term || null,
    utm_content: data.utm_content || null,
  }
}

export async function createLink(db: Db, data: LinkInput) {
  // The DB UNIQUE index on slug is the authority — we insert and handle a
  // conflict, rather than SELECT-then-INSERT (which races two concurrent
  // creates of the same slug into a raw 500).
  if (data.slug) {
    if (isReservedSlug(data.slug)) {
      throw new Error('That slug is reserved')
    }
    if (!isValidSlug(data.slug)) {
      throw new Error('Invalid slug')
    }
    try {
      const [row] = await db.insert(schema.links).values(insertValues(data, data.slug)).returning()
      return row
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new Error('Slug already taken', { cause: error })
      }
      throw error
    }
  }
  // Auto-generate: retry on the rare random collision.
  for (let i = 0; i < 5; i++) {
    try {
      const [row] = await db
        .insert(schema.links)
        .values(insertValues(data, generateSlug()))
        .returning()
      return row
    } catch (error) {
      if (!isUniqueViolation(error)) {
        throw error
      }
      // collision — try another generated slug
    }
  }
  throw new Error('Could not generate a unique slug')
}

// Omitted (undefined) -> keep current; explicit null -> clear; number -> set.
function resolveExpiresAt(input: number | null | undefined, current: Date | null): Date | null {
  if (input === undefined) {
    return current
  }
  return input === null ? null : new Date(input)
}

// Returns { row, stale } where stale is the slug(s) the caller must purge from KV.
export async function updateLink(db: Db, data: LinkInput & { id: string; enabled?: boolean }) {
  const [current] = await db
    .select()
    .from(schema.links)
    .where(eq(schema.links.id, data.id))
    .limit(1)
  if (!current) {
    throw new Error('Link not found')
  }
  let { slug } = current
  if (data.slug && data.slug !== current.slug) {
    slug = await uniqueSlug(db, data.slug)
  }
  let row
  try {
    ;[row] = await db
      .update(schema.links)
      .set({
        slug,
        url: data.url,
        comment: data.comment || null,
        enabled: data.enabled ?? current.enabled,
        // Omitted (undefined) -> preserve; explicit null -> clear; number -> set.
        // A truthy check here would silently wipe expiry on every edit that
        // doesn't resend the field (the console form never does).
        expiresAt: resolveExpiresAt(data.expiresAt, current.expiresAt),
        utm_source: data.utm_source || null,
        utm_medium: data.utm_medium || null,
        utm_campaign: data.utm_campaign || null,
        utm_term: data.utm_term || null,
        utm_content: data.utm_content || null,
        updatedAt: new Date(),
      })
      .where(eq(schema.links.id, data.id))
      .returning()
  } catch (error) {
    // Belt-and-braces for the check-then-write race on a slug change.
    if (isUniqueViolation(error)) {
      throw new Error('Slug already taken', { cause: error })
    }
    throw error
  }
  const stale = slug !== current.slug ? [current.slug, slug] : [current.slug]
  return { row, stale }
}

export async function toggleLink(db: Db, id: string, enabled: boolean) {
  const [row] = await db
    .update(schema.links)
    .set({ enabled, updatedAt: new Date() })
    .where(eq(schema.links.id, id))
    .returning()
  return row
}

export async function deleteLink(db: Db, id: string) {
  const [row] = await db.delete(schema.links).where(eq(schema.links.id, id)).returning()
  return row
}
