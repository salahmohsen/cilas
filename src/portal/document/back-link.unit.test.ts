import { describe, expect, it } from 'vitest'

import { backLinkFor } from './back-link'

describe('backLinkFor', () => {
  it.each(['articles', 'courses', 'publications'] as const)(
    'reads a valid %s row for an admin',
    (collection) => {
      expect(backLinkFor(`review:${collection}:5`, 'admin')).toEqual({ collection, id: 5 })
    },
  )

  it.each([
    'review:users:5',
    'review:articles:abc',
    'review:articles:0',
    'review:articles:-3',
    'review:articles:5:6',
    'review:articles:1.5',
    'review:articles:2147483648',
    'review:articles:9999999999',
    'review:articles:',
    'review:articles',
    'reviews:articles:5',
    'https://evil.test',
    '//evil.test/x',
    '',
  ])('gives null for %j', (from) => {
    expect(backLinkFor(from, 'admin')).toBeNull()
  })

  it('gives null for an array and for a missing value', () => {
    expect(backLinkFor(['review:articles:5', 'review:articles:6'], 'admin')).toBeNull()
    expect(backLinkFor(undefined, 'admin')).toBeNull()
  })

  it('gives null for a viewer that is not an admin', () => {
    expect(backLinkFor('review:articles:5', 'owner')).toBeNull()
  })
})
