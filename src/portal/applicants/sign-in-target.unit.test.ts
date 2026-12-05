import { describe, expect, it } from 'vitest'

import { applicantsTarget, queryOf } from './sign-in-target'

const target = (path: string, query: string) => applicantsTarget(path, new URLSearchParams(query))

describe('the sign-in target of the applicants board', () => {
  it('keeps the application, course, programme and choice, and nothing else', () => {
    expect(
      target(
        '/en/tower/applicants',
        'application=4&choice=course%3A7&course=7&programme=2&next=//evil.example&utm=x',
      ),
    ).toBe('/en/tower/applicants?application=4&course=7&programme=2&choice=course%3A7')
  })

  it('keeps the filters of the board, read as the board reads them', () => {
    expect(
      target('/en/tower/applicants', 'q=salma+%26+co&fee=needs,free,full&cycle=3&group=course'),
    ).toBe('/en/tower/applicants?q=salma+%26+co&fee=needs,full&cycle=3&group=course')
    expect(target('/en/tower/applicants', 'q=&fee=free&cycle=3x&group=status')).toBe(
      '/en/tower/applicants',
    )
  })

  it('drops a value of the wrong shape', () => {
    expect(target('/ar/tower/applicants', 'application=4abc&choice=https://evil.example')).toBe(
      '/ar/tower/applicants',
    )
  })

  it('takes the first value of a repeated name from a page query', () => {
    const query = queryOf({ application: ['12', '13'], choice: 'course:7', utm: undefined })
    expect(applicantsTarget('/en/tower/applicants', query)).toBe(
      '/en/tower/applicants?application=12&choice=course%3A7',
    )
  })

  it('answers only for the board itself', () => {
    expect(target('/en/tower', 'application=4')).toBeNull()
    expect(target('/en/tower/applicants/4', '')).toBeNull()
    expect(target('//evil.example/en/tower/applicants', '')).toBeNull()
  })
})
