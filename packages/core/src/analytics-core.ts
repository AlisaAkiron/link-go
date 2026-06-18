export interface ClickDataPoint {
  blobs: string[]
  doubles: number[]
  indexes: [string]
}

export function deviceFromUA(ua: string): 'mobile' | 'desktop' {
  return /mobile|android|iphone|ipad/i.test(ua) ? 'mobile' : 'desktop'
}

// Workers Request carries `.cf` (geo) at runtime; guard for local/dev/tests.
export function buildClickDataPoint(slug: string, request: Request): ClickDataPoint {
  const { cf } = request as Request & { cf?: { country?: string; city?: string } }
  const referrer = request.headers.get('referer') || 'direct'
  const country = cf?.country ?? request.headers.get('cf-ipcountry') ?? 'unknown'
  const device = deviceFromUA(request.headers.get('user-agent') ?? '')
  return {
    blobs: [referrer, country, device], // -> blob1, blob2, blob3
    doubles: [1], // -> double1 (count marker)
    indexes: [slug], // -> index1 (single sampling key)
  }
}

export interface AEResponse {
  meta: { name: string; type: string }[]
  data: Record<string, string | number>[]
  rows: number
}

export function parseAEResponse(json: unknown): AEResponse {
  const r = json as AEResponse
  return { meta: r.meta ?? [], data: r.data ?? [], rows: r.rows ?? 0 }
}

export interface TopRow {
  label: string
  count: number
}

export function mapTopRows(data: Record<string, string | number>[]): TopRow[] {
  return data.map((row) => ({ label: String(row.key), count: Number(row.clicks) }))
}

export interface TimePoint {
  bucket: number
  count: number
}

export function mapTimeSeries(data: Record<string, string | number>[]): TimePoint[] {
  return data.map((row) => ({ bucket: Number(row.bucket), count: Number(row.clicks) }))
}

const DATASET = 'link_clicks'

function sqlString(value: string): string {
  return `'${value.replace(/'/g, "''")}'`
}

export function sqlTotalClicks(days: number): string {
  return `SELECT SUM(_sample_interval) AS clicks FROM ${DATASET} WHERE timestamp > NOW() - INTERVAL '${days}' DAY`
}

export function sqlClicksForSlug(slug: string, days: number): string {
  return `SELECT SUM(_sample_interval) AS clicks FROM ${DATASET} WHERE index1 = ${sqlString(
    slug,
  )} AND timestamp > NOW() - INTERVAL '${days}' DAY`
}

export function sqlTopBlob(blob: 'blob1' | 'blob2' | 'blob3', days: number, limit: number): string {
  return `SELECT ${blob} AS key, SUM(_sample_interval) AS clicks FROM ${DATASET} WHERE timestamp > NOW() - INTERVAL '${days}' DAY GROUP BY key ORDER BY clicks DESC LIMIT ${limit}`
}

export function sqlTimeSeries(days: number, bucketSeconds: number): string {
  return `SELECT intDiv(toUInt32(timestamp), ${bucketSeconds}) * ${bucketSeconds} AS bucket, SUM(_sample_interval) AS clicks FROM ${DATASET} WHERE timestamp > NOW() - INTERVAL '${days}' DAY GROUP BY bucket ORDER BY bucket`
}

export function sqlClicksPerSlug(days: number): string {
  return `SELECT index1 AS key, SUM(_sample_interval) AS clicks FROM ${DATASET} WHERE timestamp > NOW() - INTERVAL '${days}' DAY GROUP BY key`
}
