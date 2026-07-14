import { isValidSlug } from '@link-go/core'
import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import {
  analyticsEnabled,
  clicksForSlug,
  clicksPerSlug,
  timeSeries,
  topCountries,
  topDevices,
  topReferrers,
  totalClicks,
} from '#/lib/analytics'
import { accessAuthMiddleware } from './middleware/auth'

const DAY = 86_400

// Belt-and-braces: the slug already comes from a DB row, but the SQL builders
// interpolate it, so reject anything outside the slug charset before it can
// reach the Analytics Engine SQL API.
const slugInput = z.object({
  slug: z.string().refine(isValidSlug, 'Invalid slug'),
})

type Overview = {
  available: boolean
  total30: number
  total7: number
  perSlug: Record<string, number>
}

const OVERVIEW_EMPTY: Overview = { available: false, total30: 0, total7: 0, perSlug: {} }

// The server function OWNS the availability signal so the UI can distinguish
// "analytics not configured / unreachable" from a genuine zero. Auth is enforced
// by the middleware before this runs; only analytics is fail-soft here.
export const overviewStats = createServerFn({ method: 'GET' })
  .middleware([accessAuthMiddleware])
  .handler(async (): Promise<Overview> => {
    if (!analyticsEnabled()) {
      return OVERVIEW_EMPTY
    }
    try {
      const [total30, total7, perSlug] = await Promise.all([
        totalClicks(30),
        totalClicks(7),
        clicksPerSlug(30),
      ])
      return { available: true, total30, total7, perSlug }
    } catch (error) {
      // eslint-disable-next-line no-console -- deliberate fail-soft diagnostic for unavailable analytics
      console.error('overviewStats failed (analytics unavailable):', error)
      return OVERVIEW_EMPTY
    }
  })

type LinkStats = {
  available: boolean
  total: number
  series: { bucket: number; count: number }[]
  referrers: { label: string; count: number }[]
  countries: { label: string; count: number }[]
  devices: { label: string; count: number }[]
}

const LINK_EMPTY: LinkStats = {
  available: false,
  total: 0,
  series: [],
  referrers: [],
  countries: [],
  devices: [],
}

export const linkAnalytics = createServerFn({ method: 'GET' })
  .middleware([accessAuthMiddleware])
  .validator(slugInput)
  .handler(async ({ data }): Promise<LinkStats> => {
    if (!analyticsEnabled()) {
      return LINK_EMPTY
    }
    const { slug } = data
    try {
      const [total, series, referrers, countries, devices] = await Promise.all([
        clicksForSlug(slug, 30),
        timeSeries(30, DAY, slug),
        topReferrers(30, 10, slug),
        topCountries(30, 10, slug),
        topDevices(30, 10, slug),
      ])
      return { available: true, total, series, referrers, countries, devices }
    } catch (error) {
      // eslint-disable-next-line no-console -- deliberate fail-soft diagnostic for unavailable analytics
      console.error('linkAnalytics failed (analytics unavailable):', error)
      return LINK_EMPTY
    }
  })
