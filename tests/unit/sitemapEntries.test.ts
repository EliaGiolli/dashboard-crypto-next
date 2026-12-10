import { describe, expect, it } from 'vitest'

import { absoluteUrl, buildSitemapEntries } from '@/core/config/sitemapEntries'

const ORIGIN = new URL('https://nexcoin.example')

describe('buildSitemapEntries', () => {
  it('lists the indexable static routes as absolute URLs', () => {
    const urls = buildSitemapEntries(ORIGIN, []).map((entry) => entry.url)

    expect(urls).toEqual([
      'https://nexcoin.example/',
      'https://nexcoin.example/crypto',
    ])
  })

  it('never lists per-user or auth pages', () => {
    const urls = buildSitemapEntries(ORIGIN, ['bitcoin']).map((e) => e.url)

    expect(urls.some((u) => u.includes('/dashboard'))).toBe(false)
    expect(urls.some((u) => u.includes('/auth'))).toBe(false)
  })

  it('adds one page per coin, without duplicates', () => {
    const urls = buildSitemapEntries(ORIGIN, [
      'bitcoin',
      'ethereum',
      'bitcoin',
    ]).map((entry) => entry.url)

    expect(urls).toContain('https://nexcoin.example/crypto/bitcoin')
    expect(urls).toContain('https://nexcoin.example/crypto/ethereum')
    expect(urls).toHaveLength(4)
  })

  it('still publishes the static routes when there are no coins (CoinGecko down)', () => {
    expect(buildSitemapEntries(ORIGIN, [])).toHaveLength(2)
  })

  it('respects a base path in the origin', () => {
    const urls = buildSitemapEntries(
      new URL('https://example.com/nexcoin/'),
      ['bitcoin']
    ).map((entry) => entry.url)

    expect(urls).toContain('https://example.com/nexcoin/crypto/bitcoin')
  })
})

describe('absoluteUrl', () => {
  it('joins a root-relative path onto a bare origin', () => {
    expect(absoluteUrl('/sitemap.xml', ORIGIN)).toBe(
      'https://nexcoin.example/sitemap.xml'
    )
  })

  it('keeps a base path with or without a trailing slash', () => {
    expect(absoluteUrl('/x', new URL('https://example.com/app'))).toBe(
      'https://example.com/app/x'
    )
    expect(absoluteUrl('/x', new URL('https://example.com/app/'))).toBe(
      'https://example.com/app/x'
    )
  })
})
