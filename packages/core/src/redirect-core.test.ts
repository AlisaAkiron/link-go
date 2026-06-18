import { describe, expect, it } from 'vitest'
import { buildRedirectUrl } from './redirect-core'

describe('buildRedirectUrl', () => {
  it('appends non-empty utm params and ref, link values win', () => {
    const url = buildRedirectUrl(
      'https://example.com/p?utm_source=old&keep=1#frag',
      { utm_source: 'news', utm_medium: '  ', utm_campaign: null },
      'alink.moe',
    )
    const u = new URL(url)
    expect(u.searchParams.get('utm_source')).toBe('news') // link wins
    expect(u.searchParams.has('utm_medium')).toBe(false) // whitespace skipped
    expect(u.searchParams.get('keep')).toBe('1') // preserved
    expect(u.searchParams.get('ref')).toBe('alink.moe')
    expect(u.hash).toBe('#frag') // fragment preserved
  })

  it('omits ref when refHost is blank', () => {
    const url = buildRedirectUrl('https://example.com/', {}, '   ')
    expect(new URL(url).searchParams.has('ref')).toBe(false)
  })
})
