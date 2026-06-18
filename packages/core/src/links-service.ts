import { desc, eq } from 'drizzle-orm'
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

// KV-cached slug lookup: hit -> CachedLink; known-miss / not-found -> null.
export async function resolveSlug(
  db: Db,
  kv: KVNamespace,
  slug: string,
): Promise<CachedLink | null> {
  const cached = decodeCache(await kv.get(slug))
  if (cached !== undefined) {
    return cached
  }
  const [row] = await db.select().from(schema.links).where(eq(schema.links.slug, slug)).limit(1)
  if (!row) {
    await kv.put(slug, MISS_SENTINEL, { expirationTtl: NEGATIVE_TTL })
    return null
  }
  const link = toCached(row)
  await kv.put(slug, encodeCache(link), { expirationTtl: POSITIVE_TTL })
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

export async function createLink(db: Db, data: LinkInput) {
  const slug = await uniqueSlug(db, data.slug)
  const [row] = await db
    .insert(schema.links)
    .values({
      slug,
      url: data.url,
      comment: data.comment || null,
      expiresAt: data.expiresAt ? new Date(data.expiresAt) : null,
      utm_source: data.utm_source || null,
      utm_medium: data.utm_medium || null,
      utm_campaign: data.utm_campaign || null,
      utm_term: data.utm_term || null,
      utm_content: data.utm_content || null,
    })
    .returning()
  return row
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
  const [row] = await db
    .update(schema.links)
    .set({
      slug,
      url: data.url,
      comment: data.comment || null,
      enabled: data.enabled ?? current.enabled,
      expiresAt: data.expiresAt ? new Date(data.expiresAt) : null,
      utm_source: data.utm_source || null,
      utm_medium: data.utm_medium || null,
      utm_campaign: data.utm_campaign || null,
      utm_term: data.utm_term || null,
      utm_content: data.utm_content || null,
      updatedAt: new Date(),
    })
    .where(eq(schema.links.id, data.id))
    .returning()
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
