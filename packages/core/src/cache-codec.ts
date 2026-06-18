export interface CachedLink {
  id: string
  url: string
  enabled: boolean
  expiresAt: number | null // unix ms, JSON-safe
  utm_source?: string | null
  utm_medium?: string | null
  utm_campaign?: string | null
  utm_term?: string | null
  utm_content?: string | null
}

export const MISS_SENTINEL = '\0miss'
export const POSITIVE_TTL = 3600 // 1h
export const NEGATIVE_TTL = 60 // 1m

export function encodeCache(link: CachedLink): string {
  return JSON.stringify(link)
}

// string hit -> CachedLink; MISS_SENTINEL -> null; KV miss (null) -> undefined
export function decodeCache(raw: string | null): CachedLink | null | undefined {
  if (raw === null) {
    return undefined
  }
  if (raw === MISS_SENTINEL) {
    return null
  }
  return JSON.parse(raw) as CachedLink
}

export function activeFromCache(cl: CachedLink, now: Date): boolean {
  if (!cl.enabled) {
    return false
  }
  if (cl.expiresAt !== null && cl.expiresAt <= now.getTime()) {
    return false
  }
  return true
}
