import {
  activeFromCache,
  buildClickDataPoint,
  buildRedirectUrl,
  getDb,
  isValidSlug,
  resolveSlug,
} from '@link-go/core'
import { Hono, type Context } from 'hono'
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

// c.executionCtx is a getter that throws when absent (e.g. unit tests); return
// undefined so resolveSlug awaits the KV write inline instead of deferring it.
function waitUntilOf(
  c: Context<{ Bindings: Bindings }>,
): ((promise: Promise<unknown>) => void) | undefined {
  try {
    const ctx = c.executionCtx
    return (promise) => ctx.waitUntil(promise)
  } catch {
    return undefined
  }
}

app.get('/:slug', async (c) => {
  const { slug } = c.req.param()
  // Reject anything outside the slug charset BEFORE any binding call. A slug is
  // ≤64 chars, so this also keeps the value under KV's 512-byte key limit
  // (an oversized key would otherwise throw and 500 the public path).
  if (!isValidSlug(slug)) {
    return c.text('Not found', 404)
  }
  // A transient D1 error (or any lookup failure) must 404, never 500 — the
  // link is simply unresolvable right now. KV writes are deferred via waitUntil.
  let link: Awaited<ReturnType<typeof resolveSlug>> = null
  try {
    link = await resolveSlug(getDb(c.env.link_go_db), c.env.LINK_CACHE, slug, waitUntilOf(c))
  } catch (error) {
    // eslint-disable-next-line no-console -- deliberate fail-soft diagnostic (captured by observability)
    console.error('resolveSlug failed for', slug, error)
    return c.text('Not found', 404)
  }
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
  // A malformed stored URL would make new URL() throw; treat as a broken link
  // (404) rather than a 500. Server-side validation makes this unreachable in
  // practice, but the public path must never crash on bad data.
  try {
    const location = buildRedirectUrl(link.url, link, c.env.APP_HOST)
    return new Response(null, {
      status: 302,
      headers: { Location: location, 'X-Robots-Tag': 'noindex' },
    })
  } catch (error) {
    // eslint-disable-next-line no-console -- deliberate fail-soft diagnostic (captured by observability)
    console.error('bad stored URL for', slug, error)
    return c.text('Not found', 404)
  }
})

// Backstop: nothing on the public redirect path should surface a raw 500 with a
// stack trace. Log for observability and return a plain 404.
app.onError((error, c) => {
  // eslint-disable-next-line no-console -- deliberate fail-soft diagnostic (captured by observability)
  console.error('redirect worker error:', error)
  return c.text('Not found', 404)
})

export { app }

export default app
