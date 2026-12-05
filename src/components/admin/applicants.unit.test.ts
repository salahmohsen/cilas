import { describe, expect, it } from 'vitest'

import { portalApplicantsHref } from './applicants-redirect'

describe('the redirect from the admin applicants page', () => {
  it.each(['en', 'ar'] as const)('opens the portal page in %s', (language) => {
    expect(portalApplicantsHref(language)).toBe(`/${language}/tower/applicants`)
  })

  it('keeps the ids an address names', () => {
    expect(portalApplicantsHref('en', { course: '3', programme: '2', application: '41' })).toBe(
      '/en/tower/applicants?course=3&programme=2&application=41',
    )
  })

  it('drops unknown parameters and values that are not ids', () => {
    expect(
      portalApplicantsHref('ar', {
        status: 'all',
        next: '//evil.example',
        course: '3&x=1',
        programme: ['1', '2'],
        application: '7',
      }),
    ).toBe('/ar/tower/applicants?application=7')
  })
})
