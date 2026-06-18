import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import {
  clicksForSlug,
  clicksPerSlug,
  timeSeries,
  topCountries,
  topDevices,
  topReferrers,
  totalClicks,
} from '#/lib/analytics'
import { accessAuthMiddleware } from './middleware/auth'

const HOUR = 3600
const DAY = 86_400

export const overviewStats = createServerFn({ method: 'GET' })
  .middleware([accessAuthMiddleware])
  .handler(async () => {
    const [total30, total7, perSlug] = await Promise.all([
      totalClicks(30),
      totalClicks(7),
      clicksPerSlug(30),
    ])
    return { total30, total7, perSlug }
  })

export const linkAnalytics = createServerFn({ method: 'GET' })
  .middleware([accessAuthMiddleware])
  .validator(z.object({ slug: z.string() }))
  .handler(async ({ data }) => {
    const [total, series, referrers, countries, devices] = await Promise.all([
      clicksForSlug(data.slug, 30),
      timeSeries(30, DAY),
      topReferrers(30),
      topCountries(30),
      topDevices(30),
    ])
    return { total, series, referrers, countries, devices }
  })

export const recentTimeSeries = createServerFn({ method: 'GET' })
  .middleware([accessAuthMiddleware])
  .handler(async () => {
    return timeSeries(1, HOUR)
  })
