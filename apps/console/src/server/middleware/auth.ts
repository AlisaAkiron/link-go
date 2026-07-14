import { createMiddleware } from '@tanstack/react-start'
import { getCookie, getRequestHeader } from '@tanstack/react-start/server'
import { createRemoteJWKSet, jwtVerify } from 'jose'

let jwksFor: { teamDomain: string; jwks: ReturnType<typeof createRemoteJWKSet> } | undefined =
  undefined

type Identity = {
  email: string
  sub: string
}

const DEV_IDENTITY: Identity = { email: 'dev@demo.local', sub: 'dev-sub' }

const CLOUDFLARE_ACCESS_TOKEN_HEADER = 'cf-access-jwt-assertion'
const CLOUDFLARE_AUTHORIZATION_COOKIE = 'CF_Authorization'

const getIdentity = async (): Promise<Identity | null> => {
  if (__ACCESS_DEV_BYPASS__) {
    return DEV_IDENTITY
  }

  const token =
    getRequestHeader(CLOUDFLARE_ACCESS_TOKEN_HEADER) || getCookie(CLOUDFLARE_AUTHORIZATION_COOKIE)
  if (!token) {
    return null
  }

  const teamDomain = process.env.CF_ACCESS_TEAM_DOMAIN
  const audience = process.env.CF_ACCESS_AUD
  // Fail CLOSED: with either value missing, jose would skip the audience check
  // entirely (any valid team JWT would pass). Never verify against empty config.
  if (!teamDomain || !audience) {
    return null
  }

  if (!jwksFor || jwksFor.teamDomain !== teamDomain) {
    jwksFor = {
      teamDomain,
      jwks: createRemoteJWKSet(new URL(`${teamDomain}/cdn-cgi/access/certs`)),
    }
  }

  try {
    const { payload } = await jwtVerify(token, jwksFor.jwks, {
      issuer: teamDomain, // full team domain incl. https://
      audience, // Application AUD tag (guaranteed present above)
      algorithms: ['RS256'],
    })
    return { email: String(payload.email ?? ''), sub: String(payload.sub ?? '') }
  } catch {
    return null
  }
}

export const accessAuthMiddleware = createMiddleware({ type: 'function' }).server(
  async ({ next }) => {
    const identity = await getIdentity()
    if (!identity) {
      throw new Response('Unauthorized', { status: 401 })
    }
    return next({ context: { identity } })
  },
)
