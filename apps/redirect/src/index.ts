import {
  activeFromCache,
  buildClickDataPoint,
  buildRedirectUrl,
  getDb,
  resolveSlug,
} from '@link-go/core'
import { Hono } from 'hono'
import LANDING_HTML from './landing.html'
import LOGO_SVG from './logo.svg'

export type Bindings = {
  link_go_db: D1Database
  LINK_CACHE: KVNamespace
  // Optional: Analytics Engine may be unprovisioned in local dev. Guard before use.
  ANALYTICS?: AnalyticsEngineDataset
  APP_HOST: string
}

const app = new Hono<{ Bindings: Bindings }>()

app.get('/', (c) => c.html(LANDING_HTML))
app.get('/logo.svg', (c) =>
  c.body(LOGO_SVG, 200, {
    'Content-Type': 'image/svg+xml',
    'Cache-Control': 'public, max-age=86400',
  }),
)
// Browsers probe /favicon.ico by default — point it at the same SVG favicon.
app.get('/favicon.ico', (c) => c.redirect('/logo.svg', 301))
app.get('/robots.txt', (c) => c.text('User-agent: *\nDisallow: /\n'))

app.get('/:slug', async (c) => {
  const { slug } = c.req.param()
  const link = await resolveSlug(getDb(c.env.link_go_db), c.env.LINK_CACHE, slug)
  if (!link || !activeFromCache(link, new Date())) {
    return c.text('Not found', 404)
  }
  // Fire-and-forget click tracking — do not await. Analytics is best-effort:
  // when the binding is unavailable (local dev / unprovisioned) skip it so a
  // redirect never fails on missing analytics.
  try {
    c.env.ANALYTICS?.writeDataPoint(buildClickDataPoint(slug, c.req.raw))
  } catch {
    // ignore — analytics must never break the redirect path
  }
  const location = buildRedirectUrl(link.url, link, c.env.APP_HOST)
  return new Response(null, {
    status: 302,
    headers: { Location: location, 'X-Robots-Tag': 'noindex' },
  })
})

export { app }

export default app
