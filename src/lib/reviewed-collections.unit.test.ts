import { describe, expect, it } from 'vitest'

import { inboxLinkOf, inboxPath, itemKeyOf, itemParamOf, reviewKey } from './reviewed-collections'

describe('the Inbox item link', () => {
  it.each(['articles', 'courses', 'publications'] as const)(
    'names a %s item, and reads back as its row key',
    (collection) => {
      const path = inboxPath(collection, 42)
      expect(path).toBe(`/tower/inbox?item=${collection}:42`)
      const item = new URL(path, 'https://example.test').searchParams.get('item')
      expect(itemKeyOf(item)).toBe(reviewKey(collection, 42))
      expect(itemParamOf(reviewKey(collection, 42))).toBe(item)
    },
  )

  it.each([
    undefined,
    '',
    'users:1',
    'articles',
    'articles:',
    'articles:0',
    'articles:abc',
    'articles:1:2',
    'articles:-1',
    '//evil.test',
  ])('reads no item from %j', (value) => {
    expect(itemKeyOf(value)).toBeNull()
  })

  it('takes the first of a repeated parameter', () => {
    expect(itemKeyOf(['courses:3', 'courses:4'])).toBe(reviewKey('courses', 3))
  })

  it('a row that is no thread has no parameter', () => {
    expect(itemParamOf('applicants')).toBeNull()
    expect(itemParamOf('update:5')).toBeNull()
  })

  it('an old review address keeps its item, else opens the plain Inbox', () => {
    expect(inboxLinkOf('publications', '7')).toBe('/tower/inbox?item=publications:7')
    expect(inboxLinkOf('users', '1')).toBe('/tower/inbox')
    expect(inboxLinkOf('articles', 'abc')).toBe('/tower/inbox')
  })
})
