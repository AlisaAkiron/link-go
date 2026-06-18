import {
  createLink as coreCreate,
  deleteLink as coreDelete,
  invalidate,
  listLinks as coreList,
  toggleLink as coreToggle,
  updateLink as coreUpdate,
} from '@link-go/core'
import { createServerFn } from '@tanstack/react-start'
import { env as workerEnv } from 'cloudflare:workers'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { getDb, schema } from '#/db/index'
import { accessAuthMiddleware } from '#/server/middleware/auth'

const createInput = z.object({
  slug: z.string().trim().optional(),
  url: z.string().min(1),
  comment: z.string().trim().optional(),
  expiresAt: z.number().nullable().optional(),
  utm_source: z.string().trim().optional(),
  utm_medium: z.string().trim().optional(),
  utm_campaign: z.string().trim().optional(),
  utm_term: z.string().trim().optional(),
  utm_content: z.string().trim().optional(),
})
const updateInput = createInput.extend({ id: z.string().min(1), enabled: z.boolean().optional() })
const listInput = z
  .object({
    page: z.number().min(1).optional(),
    size: z.number().min(1).max(100).optional(),
  })
  .optional()

export const listLinks = createServerFn({ method: 'GET' })
  .middleware([accessAuthMiddleware])
  .validator(listInput)
  .handler(async ({ data }) => coreList(getDb(), data?.page ?? 1, data?.size ?? 20))

export const getLink = createServerFn({ method: 'GET' })
  .middleware([accessAuthMiddleware])
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data }) => {
    const db = getDb()
    const [row] = await db.select().from(schema.links).where(eq(schema.links.id, data.id)).limit(1)
    return row ?? null
  })

export const createLink = createServerFn({ method: 'POST' })
  .middleware([accessAuthMiddleware])
  .validator(createInput)
  .handler(async ({ data }) => coreCreate(getDb(), data))

export const updateLink = createServerFn({ method: 'POST' })
  .middleware([accessAuthMiddleware])
  .validator(updateInput)
  .handler(async ({ data }) => {
    const { row, stale } = await coreUpdate(getDb(), data)
    await Promise.all(stale.map((s) => invalidate(workerEnv.LINK_CACHE, s)))
    return row
  })

export const toggleLink = createServerFn({ method: 'POST' })
  .middleware([accessAuthMiddleware])
  .validator(z.object({ id: z.string(), enabled: z.boolean() }))
  .handler(async ({ data }) => {
    const row = await coreToggle(getDb(), data.id, data.enabled)
    if (row) {
      await invalidate(workerEnv.LINK_CACHE, row.slug)
    }
    return row
  })

export const deleteLink = createServerFn({ method: 'POST' })
  .middleware([accessAuthMiddleware])
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data }) => {
    const row = await coreDelete(getDb(), data.id)
    if (row) {
      await invalidate(workerEnv.LINK_CACHE, row.slug)
    }
    return { id: data.id }
  })
