import { describe, expect, it } from 'vitest'
import {
  buildClickDataPoint,
  deviceFromUA,
  mapTopRows,
  sqlClicksForSlug,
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

  it('uses SUM(_sample_interval) for counts', () => {
    expect(sqlTotalClicks(7)).toContain('SUM(_sample_interval)')
  })

  it('maps top rows', () => {
    expect(mapTopRows([{ key: 'x', clicks: 5 }])).toEqual([{ label: 'x', count: 5 }])
  })
})
