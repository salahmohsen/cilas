import { describe, expect, it } from 'vitest'

import { optionalSiteLink } from './validators'

describe('optionalSiteLink', () => {
  it.each(['', null, undefined, '/courses', '/courses/drawing?x=1', 'https://example.org/a'])(
    'accepts %j',
    (value) => expect(optionalSiteLink(value)).toBe(true),
  )

  it.each(['courses', '//evil.example', 'javascript:alert(1)', 'mailto:a@b.c'])(
    'refuses %j',
    (value) => expect(optionalSiteLink(value)).toBeTypeOf('string'),
  )

  it('asks to leave out the language', () => {
    expect(optionalSiteLink('/en/courses')).toMatch(/Leave out the language/)
    expect(optionalSiteLink('/ar')).toMatch(/Leave out the language/)
    expect(optionalSiteLink('/ar?from=notice')).toMatch(/Leave out the language/)
    expect(optionalSiteLink('/en#top')).toMatch(/Leave out the language/)
    expect(optionalSiteLink('/english')).toBe(true)
  })
})
