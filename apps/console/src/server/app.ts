import { createServerFn } from '@tanstack/react-start'
import { env } from 'cloudflare:workers'
import { accessAuthMiddleware } from '#/server/middleware/auth'

// Root-loader context: the gated identity plus the public short-link host —
// the UI needs APP_HOST to build canonical short URLs (the console runs on
// console.<host>, so location.origin would produce wrong copy targets).
export const getAppContext = createServerFn({ method: 'GET' })
  .middleware([accessAuthMiddleware])
  .handler(async ({ context }) => ({
    identity: context.identity,
    appHost: env.APP_HOST,
  }))
