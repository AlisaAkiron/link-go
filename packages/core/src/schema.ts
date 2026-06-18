import { sql } from 'drizzle-orm'
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'
import { uuidv7 } from 'uuidv7'

export const links = sqliteTable('links', {
  id: text('id')
    .primaryKey()
    .$defaultFn(() => uuidv7()), // UUIDv7 text PK (never int autoincrement)
  slug: text('slug').notNull().unique(),
  url: text('url').notNull(),
  comment: text('comment'),
  // UTM tracking params (snake_case props match the redirect query-param names)
  utm_source: text('utm_source'),
  utm_medium: text('utm_medium'),
  utm_campaign: text('utm_campaign'),
  utm_term: text('utm_term'),
  utm_content: text('utm_content'),
  enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
  expiresAt: integer('expires_at', { mode: 'timestamp' }),
  createdAt: integer('created_at', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`),
  updatedAt: integer('updated_at', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`),
})

export type Link = typeof links.$inferSelect
export type NewLink = typeof links.$inferInsert
