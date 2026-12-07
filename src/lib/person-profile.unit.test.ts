import { describe, expect, it } from 'vitest'

import { ALL_ON } from '@/lib/people-pages'
import {
  governanceTerm,
  personDirectory,
  personRoles,
  profileIsEmpty,
  type ProfileCounts,
} from '@/lib/person-profile'

const none: ProfileCounts = {
  taught: 0,
  written: 0,
  credited: 0,
  events: 0,
  community: 0,
  governance: [],
  memberships: 0,
}

describe('a person page’s roles', () => {
  it('names each role the person’s work and places give, in a set order', () => {
    expect(personRoles({ ...none, taught: 10, written: 1, credited: 8, memberships: 2 })).toEqual([
      'fellow',
      'cilasian',
      'author',
    ])
    expect(personRoles({ ...none, taught: 3, events: 1 })).toEqual(['fellow', 'speaker'])
    expect(personRoles({ ...none, governance: [{ role: 'advisor' }] })).toEqual(['advisor'])
    expect(personRoles(none)).toEqual([])
  })

  it('files the page under the first of its roles’ lists that is on', () => {
    expect(personDirectory(['fellow', 'cilasian'], ALL_ON)).toBe('fellows')
    expect(personDirectory(['advisor', 'cilasian'], ALL_ON)).toBe('governance')
    expect(personDirectory(['cilasian'], ALL_ON)).toBe('cilasians')
    expect(personDirectory(['advisor'], { ...ALL_ON, governance: false })).toBeNull()
    expect(personDirectory(['speaker', 'author'], ALL_ON)).toBeNull()
  })

  it('calls a page empty only with no work and no place at CILAS', () => {
    expect(profileIsEmpty(none)).toBe(true)
    expect(profileIsEmpty({ ...none, governance: [{ role: 'trustee' }] })).toBe(false)
    expect(profileIsEmpty({ ...none, memberships: 1 })).toBe(false)
    expect(profileIsEmpty({ ...none, events: 1 })).toBe(false)
  })

  it('words a governance term in the page’s digits', () => {
    const since = (year: number) => `Since ${year}`
    expect(governanceTerm(2016, 2020, 'en', since)).toBe('2016–2020')
    expect(governanceTerm(2016, 2020, 'ar', since)).toBe('٢٠١٦–٢٠٢٠')
    expect(governanceTerm(2016, null, 'en', since)).toBe('Since 2016')
    expect(governanceTerm(null, 2020, 'en', since)).toBeNull()
  })
})
