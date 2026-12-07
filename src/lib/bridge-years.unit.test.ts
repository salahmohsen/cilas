import { describe, expect, it } from 'vitest'

import { bridgeYearOf, isPopulatedBridgeYear, publicNote, sortBridgeYears } from './bridge-years'

const NOW = new Date('2026-12-07T12:00:00Z')

const overview = {
  root: {
    type: 'root',
    children: [{ type: 'paragraph', children: [{ type: 'text', text: 'About the year' }] }],
  },
}

describe('Bridge years', () => {
  it('orders cohorts by the year they start, latest first, and drops other slugs', () => {
    const slugs = [
      'bridge-programme-2013-2014',
      'probe-bridge-a85ae5d5',
      'bridge-programme-2019-2020-alexandria',
      'bridge-programme-2025-2026',
      'bridge-programme-2018-2019-alexandria',
      'bridge-programme-2019-2020',
      'bridge-programme-draft',
    ].map((slug) => ({ slug }))
    expect(sortBridgeYears(slugs).map((p) => p.slug)).toEqual([
      'bridge-programme-2025-2026',
      'bridge-programme-2019-2020',
      'bridge-programme-2019-2020-alexandria',
      'bridge-programme-2018-2019-alexandria',
      'bridge-programme-2013-2014',
    ])
  })

  it('reads the span and city from a slug', () => {
    expect(bridgeYearOf('bridge-programme-2018-2019-alexandria')).toEqual({
      start: 2018,
      span: '2018-2019',
      place: 'alexandria',
    })
    expect(bridgeYearOf('probe-bridge-a85ae5d5')).toBeNull()
  })

  it('shows a year once it has a course, an overview or open registration', () => {
    const empty = { courses: 0, overview: null, registration: null }
    expect(isPopulatedBridgeYear(empty, NOW)).toBe(false)
    expect(isPopulatedBridgeYear({ ...empty, registration: { method: 'closed' } }, NOW)).toBe(false)
    expect(
      isPopulatedBridgeYear(
        { ...empty, registration: { method: 'form', deadline: '2026-01-01' } },
        NOW,
      ),
    ).toBe(false)

    expect(isPopulatedBridgeYear({ ...empty, courses: 1 }, NOW)).toBe(true)
    expect(isPopulatedBridgeYear({ ...empty, overview }, NOW)).toBe(true)
    expect(
      isPopulatedBridgeYear(
        { ...empty, registration: { method: 'form', deadline: '2027-01-15' } },
        NOW,
      ),
    ).toBe(true)
  })

  it('never shows an editor note', () => {
    expect(publicNote('Unverified year: no cohort page in the archive')).toBeNull()
    expect(publicNote('  unverified YEAR')).toBeNull()
    expect(publicNote('')).toBeNull()
    expect(publicNote(null)).toBeNull()
    expect(publicNote('Saturday, Tuesday and Thursday')).toBe('Saturday, Tuesday and Thursday')
  })
})
