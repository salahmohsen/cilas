import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import type { User } from '@/payload-types'

import { runInRequest } from '../../../testing/next-request.test-utils'
import { createTracker, uniq } from '../../../testing/payload.fixture'
import { calendarWorld, type CalendarWorld } from '../../../testing/portal-calendar.fixture'
import { holdSpacesMode } from '../../../testing/portal.fixture'
import { calendarMeetings } from './calendar-meetings'
import { courseKindOf, MINE, OTHER } from './portal-items'

let payload: Payload
const { track, cleanup } = createTracker()
let world: CalendarWorld
let spaces: Awaited<ReturnType<typeof holdSpacesMode>> | undefined

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  spaces = await holdSpacesMode(payload)
  await spaces.set('on')
  world = await calendarWorld(payload, track)
  const { id: person } = await payload.create({
    collection: 'people',
    data: { name: 'Calendar admin', slug: uniq('calendar-admin') },
    overrideAccess: true,
  })
  await payload.update({
    collection: 'users',
    id: world.accounts.admin.id,
    data: { person },
    overrideAccess: true,
  })
  track(
    'enrollments',
    await payload.create({
      collection: 'enrollments',
      data: {
        person,
        course: world.communityCourse.id,
        status: 'accepted',
        source: 'admin',
      },
      overrideAccess: true,
    }),
  )
})

afterAll(async () => {
  try {
    await cleanup(payload)
  } finally {
    await spaces?.release()
    await payload.destroy()
  }
})

const kindsFor = async (role: 'admin' | 'student') => {
  const user = (await payload.findByID({
    collection: 'users',
    id: world.accounts[role].id,
    depth: 0,
    overrideAccess: true,
  })) as User
  const { result } = await runInRequest(() => calendarMeetings(payload, user, 'en'))
  const courses = {
    community: world.communityCourse,
    stranger: world.stranger,
    owner: world.owner,
    draft: world.draft,
    other: world.other,
  }
  return {
    hidden: result.hidden,
    kinds: Object.fromEntries(
      Object.entries(courses).flatMap(([name, { id, session }]) =>
        result.all.some((meeting) => meeting.sessionTitle === session)
          ? [[name, courseKindOf(String(id), result.ownIds)]]
          : [],
      ),
    ),
  }
}

describe('calendarMeetings', () => {
  it('gives an admin all of CILAS, private tiers and drafts too, with the admin’s own courses marked', async () => {
    expect(await kindsFor('admin')).toEqual({
      hidden: [],
      kinds: { community: MINE, stranger: OTHER, owner: OTHER, draft: OTHER, other: OTHER },
    })
  })

  it('keeps a student’s calendar to their own courses and the public ones, with Other courses off', async () => {
    expect(await kindsFor('student')).toEqual({
      hidden: [OTHER],
      kinds: { community: MINE, other: OTHER },
    })
  })
})
