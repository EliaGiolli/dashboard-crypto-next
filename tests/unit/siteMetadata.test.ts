import { describe, expect, it, vi } from 'vitest'

// envParser validates the real process.env at import time; the unit project
// has none, and these tests only need the origin.
vi.mock('@/core/config/envParser', () => ({
  env: { BETTER_AUTH_URL: 'https://nexcoin.example' },
}))

const { SITE_NAME, SITE_URL, pageMetadata } = await import(
  '@/core/config/siteMetadata'
)

describe('pageMetadata', () => {
  const crypto = pageMetadata({
    title: 'Le nostre criptovalute',
    description: 'Prezzi delle crypto.',
    path: '/crypto',
  })

  it('sets the bare title, leaving the template to the root layout', () => {
    expect(crypto.title).toBe('Le nostre criptovalute')
  })

  it('gives each route its own og:url', () => {
    expect(crypto.openGraph?.url).toBe('/crypto')
  })

  it('applies the template to the OG and Twitter titles, which it does not reach', () => {
    expect(crypto.openGraph?.title).toBe(`Le nostre criptovalute | ${SITE_NAME}`)
    expect(crypto.twitter?.title).toBe(`Le nostre criptovalute | ${SITE_NAME}`)
  })

  it('keeps the shared OG and Twitter fields that shallow merging would drop', () => {
    expect(crypto.openGraph).toMatchObject({
      siteName: SITE_NAME,
      locale: 'it_IT',
      type: 'website',
    })
    expect(crypto.twitter).toMatchObject({ card: 'summary_large_image' })
  })

  // A route's own openGraph/twitter replaces the inherited file-based image,
  // so without this every pageMetadata() route shared with no image.
  it('carries the site-wide share image into both cards', () => {
    expect(crypto.openGraph?.images).toEqual([
      expect.objectContaining({ url: '/opengraph-image', width: 1200, height: 630 }),
    ])
    expect(crypto.twitter?.images).toEqual([
      expect.objectContaining({ url: '/opengraph-image' }),
    ])
  })

  it('uses a route\'s own share image when given, in both cards', () => {
    const coin = pageMetadata({
      title: 'Bitcoin (BTC)',
      description: 'Bitcoin.',
      path: '/crypto/bitcoin',
      image: { url: '/crypto/bitcoin/opengraph-image', alt: 'Bitcoin (BTC) su NexCoin' },
    })

    const expected = [
      expect.objectContaining({
        url: '/crypto/bitcoin/opengraph-image',
        alt: 'Bitcoin (BTC) su NexCoin',
        width: 1200,
        height: 630,
      }),
    ]
    expect(coin.openGraph?.images).toEqual(expected)
    expect(coin.twitter?.images).toEqual(expected)
  })

  it('omits title on the home route so the root default applies', () => {
    const home = pageMetadata({ description: 'Home.', path: '/' })

    expect(home).not.toHaveProperty('title')
    expect(home.openGraph?.title).toBe(SITE_NAME)
    expect(home.openGraph?.url).toBe('/')
  })
})

describe('SITE_URL', () => {
  it('is the public origin from BETTER_AUTH_URL', () => {
    expect(SITE_URL.href).toBe('https://nexcoin.example/')
  })
})
