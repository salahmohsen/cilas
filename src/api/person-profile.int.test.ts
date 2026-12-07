import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { getContributions, getPerson, getPersonAffiliations } from '@/api/people.api'
import config from '@/payload.config'

import { runInRequest } from '../../testing/next-request.test-utils'
import { createTracker, uniq } from '../../testing/payload.fixture'

let payload: Payload
let person: { id: number; slug: string }
const { track, cleanup } = createTracker()

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  const created = track(
    'people',
    await payload.create({
      collection: 'people',
      data: { name: 'Profile probe', slug: uniq('profile-probe'), visible: true },
      overrideAccess: true,
    }),
  )
  person = { id: created.id, slug: created.slug! }
  const place = track(
    'places',
    await payload.create({
      collection: 'places',
      data: { name: 'Profile probe place', slug: uniq('profile-probe-place'), city: uniq('Probe') },
      overrideAccess: true,
    }),
  ).id
  const cycle = track(
    'cycles',
    await payload.create({
      collection: 'cycles',
      data: { season: 'fall', start_year: 2019, place },
      overrideAccess: true,
    }),
  ).id
  track(
    'courses',
    await payload.create({
      collection: 'courses',
      locale: 'en',
      data: {
        title: 'Profile probe course',
        slug: uniq('profile-probe-course'),
        course_type: 'LAB',
        tier: 'public',
        cycle,
        fellows: [person.id],
        registration: { mode: 'closed' },
        _status: 'published',
      },
      overrideAccess: true,
    }),
  )
  track(
    'events',
    await payload.create({
      collection: 'events',
      locale: 'en',
      data: {
        title: 'Profile probe talk',
        slug: uniq('profile-probe-talk'),
        tier: 'public',
        event_type: 'talk',
        speakers: [{ person: person.id }],
        _status: 'published',
      },
      overrideAccess: true,
    }),
  )
  track(
    'governance',
    await payload.create({
      collection: 'governance',
      locale: 'en',
      data: { person: person.id, role: 'advisor', advises_on: 'curricula', term_from: 2016 },
      overrideAccess: true,
    }),
  )
})

afterAll(async () => {
  await cleanup(payload)
})

describe('a person page’s data', () => {
  it('lists the courses they taught with the cycle’s term, and the events they speak at', async () => {
    const found = (await getPerson(payload, person.slug, 'ar'))!
    const { result } = await runInRequest(() => getContributions(payload, found, 'ar'))
    expect(result.taught.map((c) => [c.title, c.season?.label, c.year])).toEqual([
      ['Profile probe course', 'الخريف', '٢٠١٩'],
    ])
    expect(result.events.map((e) => e.title)).toEqual(['Profile probe talk'])
  })

  it('reads their governance terms', async () => {
    const { governance, memberships } = await getPersonAffiliations(payload, person.id, 'en')
    expect(governance).toEqual([
      {
        role: 'advisor',
        title: null,
        boardRole: null,
        advisesOn: 'curricula',
        termFrom: 2016,
        termTo: null,
      },
    ])
    expect(memberships).toEqual([])
  })
})
