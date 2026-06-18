// src/lib/redirect-core.ts
export interface UtmParams {
  utm_source?: string | null
  utm_medium?: string | null
  utm_campaign?: string | null
  utm_term?: string | null
  utm_content?: string | null
}

const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'] as const

// Returns targetUrl with non-empty utm_* params and ref=<refHost> applied.
// Link values overwrite same-named params already on the destination (link wins);
// the app-controlled ref always overwrites. Other query params and the #fragment
// are preserved. Empty / whitespace-only / null / undefined values are skipped;
// kept values are trimmed before use.
// targetUrl must be an absolute URL (guaranteed upstream by normalizeUrl in
// links-core.ts) — new URL() will throw on a malformed or relative URL.
export function buildRedirectUrl(targetUrl: string, utm: UtmParams, refHost: string): string {
  const url = new URL(targetUrl)
  for (const key of UTM_KEYS) {
    const value = utm[key]
    if (typeof value === 'string' && value.trim() !== '') {
      url.searchParams.set(key, value.trim())
    }
  }
  if (refHost.trim() !== '') {
    url.searchParams.set('ref', refHost.trim())
  }
  return url.toString()
}
