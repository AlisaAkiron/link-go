import { describe, expect, it } from 'vitest'
import {
  buildClickDataPoint,
  deviceFromUA,
  mapTopRows,
  sqlClicksForSlug,
  sqlTimeSeries,
  sqlTopBlob,
  sqlTotalClicks,
} from './analytics-core'

describe('analytics-core', () => {
  it('classifies device from UA', () => {
    expect(deviceFromUA('iPhone')).toBe('mobile')
    expect(deviceFromUA('Mozilla/5.0 (Macintosh)')).toBe('desktop')
  })

  it('builds a click data point with slug as the single index', () => {
    const req = new Request('https://alink.moe/abc', {
      headers: { referer: 'https://t.co', 'user-agent': 'android', 'cf-ipcountry': 'JP' },
    })
    const dp = buildClickDataPoint('abc', req)
    expect(dp.indexes).toEqual(['abc'])
    expect(dp.doubles).toEqual([1])
    expect(dp.blobs).toEqual(['https://t.co', 'JP', 'mobile'])
  })

  it('escapes single quotes in slug SQL', () => {
    expect(sqlClicksForSlug("a'b", 30)).toContain("index1 = 'a''b'")
  })

  it('escapes backslashes before quotes so a trailing \\ cannot break out', () => {
    // ClickHouse treats \ as an escape char; a lone backslash-quote injection
    // must be neutralized (\ -> \\, ' -> '').
    const sql = sqlClicksForSlug("x\\' OR 1=1-- ", 30)
    expect(sql).toContain("index1 = 'x\\\\'' OR 1=1-- '")
    expect(sql).not.toContain("'x\\' OR")
  })

  it('scopes top-blob and time-series queries to a slug when given', () => {
    expect(sqlTopBlob('blob1', 30, 10, 'abc')).toContain("index1 = 'abc'")
    expect(sqlTimeSeries(30, 86_400, 'abc')).toContain("index1 = 'abc'")
  })

  it('omits the slug filter for account-wide queries', () => {
    expect(sqlTopBlob('blob1', 30, 10)).not.toContain('index1')
    expect(sqlTimeSeries(30, 86_400)).not.toContain('index1')
  })

  it('uses SUM(_sample_interval) for counts', () => {
    expect(sqlTotalClicks(7)).toContain('SUM(_sample_interval)')
  })

  it('maps top rows', () => {
    expect(mapTopRows([{ key: 'x', clicks: 5 }])).toEqual([{ label: 'x', count: 5 }])
  })
})
