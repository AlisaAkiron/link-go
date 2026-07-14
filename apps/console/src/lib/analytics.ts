import {
  mapTimeSeries,
  mapTopRows,
  parseAEResponse,
  sqlClicksForSlug,
  sqlClicksPerSlug,
  sqlTimeSeries,
  sqlTopBlob,
  sqlTotalClicks,
} from '@link-go/core'

// Analytics Engine is disabled unless real Cloudflare credentials are present.
// In local dev the account id is the wrangler placeholder, so we skip the SQL
// API entirely (no fetch, no 404 noise) and callers surface "unavailable".
export function analyticsEnabled() {
  const { CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN } = process.env
  return Boolean(
    CLOUDFLARE_ACCOUNT_ID &&
    CLOUDFLARE_API_TOKEN &&
    !CLOUDFLARE_ACCOUNT_ID.startsWith('replace-with'),
  )
}

async function runSql(sql: string) {
  if (!analyticsEnabled()) {
    return { meta: [], data: [], rows: 0 }
  }
  const { CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN } = process.env
  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${CLOUDFLARE_ACCOUNT_ID}/analytics_engine/sql`,
    { method: 'POST', headers: { Authorization: `Bearer ${CLOUDFLARE_API_TOKEN}` }, body: sql },
  )
  if (!res.ok) {
    throw new Error(`AE SQL ${res.status}: ${await res.text()}`)
  }
  return parseAEResponse(await res.json())
}

const firstCount = (data: Record<string, string | number>[]) =>
  data.length ? Number(data[0].clicks) : 0

export async function totalClicks(days: number) {
  const result = await runSql(sqlTotalClicks(days))
  return firstCount(result.data)
}

export async function clicksForSlug(slug: string, days: number) {
  const result = await runSql(sqlClicksForSlug(slug, days))
  return firstCount(result.data)
}

// slug omitted -> account-wide (dashboard); slug set -> scoped to one link.
export async function topReferrers(days: number, limit = 10, slug?: string) {
  const result = await runSql(sqlTopBlob('blob1', days, limit, slug))
  return mapTopRows(result.data)
}

export async function topCountries(days: number, limit = 10, slug?: string) {
  const result = await runSql(sqlTopBlob('blob2', days, limit, slug))
  return mapTopRows(result.data)
}

export async function topDevices(days: number, limit = 10, slug?: string) {
  const result = await runSql(sqlTopBlob('blob3', days, limit, slug))
  return mapTopRows(result.data)
}

export async function timeSeries(days: number, bucketSeconds: number, slug?: string) {
  const result = await runSql(sqlTimeSeries(days, bucketSeconds, slug))
  return mapTimeSeries(result.data)
}

// One grouped query -> { slug: clicks } for the admin list, avoiding N queries.
export async function clicksPerSlug(days: number): Promise<Record<string, number>> {
  const { data } = await runSql(sqlClicksPerSlug(days))
  const out: Record<string, number> = {}
  for (const row of data) {
    out[String(row.key)] = Number(row.clicks)
  }
  return out
}
