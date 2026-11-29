import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { readerCourseIds } from '@/lib/reader-courses'
import config from '@/payload.config'
import type { User } from '@/payload-types'

import { createTracker } from '../../../testing/payload.fixture'
import { calendarWorld, type CalendarWorld } from '../../../testing/portal-calendar.fixture'
import { holdSpacesMode } from '../../../testing/portal.fixture'
import { nextSession } from './next-session'
import { homeCourseScope, homeMeetings } from './scope'

let payload: Payload
const { track, cleanup } = createTracker()
let world: CalendarWorld
let spaces: Awaited<ReturnType<typeof holdSpacesMode>> | undefined

const userOf = (id: number) =>
  payload.findByID({ collection: 'users', id, depth: 0, overrideAccess: true }) as Promise<User>

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  spaces = await holdSpacesMode(payload)
  await spaces.set('on')
  world = await calendarWorld(payload, track)
})

afterAll(async () => {
  try {
    await cleanup(payload)
  } finally {
    await spaces?.release()
    await payload.destroy()
  }
})

describe('nextSession', () => {
  it('skips earlier cancelled and past meetings across the reader’s courses', async () => {
    for (const [date, cancelled] of [
      ['2000-01-01', false],
      ['2034-10-01', true],
    ] as const) {
      track(
        'sessions',
        await payload.create({
          collection: 'sessions',
          data: {
            course: world.communityCourse.id,
            title: 'Earlier session',
            cancelled,
            meetings: [{ date, start_time: '09:00', end_time: '10:00' }],
          },
          overrideAccess: true,
        }),
      )
    }
    const user = await userOf(world.accounts.student.id)
    expect(await nextSession(payload, user, 'en')).toMatchObject({ date: '2034-10-05' })
  })

  it('links a reader who has the room to the room', async () => {
    const user = await userOf(world.accounts.student.id)
    const meeting = await nextSession(payload, user, 'en')
    expect([world.course.path, world.otherCourse.path]).toContain(meeting?.href)
  })

  it('returns null without a course', async () => {
    expect(await nextSession(payload, await userOf(world.loners.student.id), 'en')).toBeNull()
  })

  it('gives an admin with no course the next session in CILAS', async () => {
    const meeting = await nextSession(payload, await userOf(world.accounts.admin.id), 'en')
    expect(meeting).not.toBeNull()
    expect(meeting!.date <= '2034-10-05').toBe(true)
  })
})

describe('homeCourseScope', () => {
  const everyCourse = () => [
    ...world.portalCourses,
    ...[
      world.communityCourse,
      world.other,
      world.draft,
      world.owner,
      world.stranger,
      world.pending,
    ].map(({ id }) => id),
  ]

  it('gives an admin every course the admin can read, drafts and private tiers included', async () => {
    const admin = await userOf(world.accounts.admin.id)
    const scope = await homeCourseScope(payload, admin)
    expect(scope.reach).toBe('cilas')
    expect(scope.courseIds).toEqual(expect.arrayContaining(everyCourse()))
    const gated = await payload.find({
      collection: 'courses',
      depth: 0,
      pagination: false,
      select: { slug: true },
      user: admin,
      overrideAccess: false,
    })
    expect(scope.courseIds.toSorted()).toEqual(gated.docs.map(({ id }) => id).toSorted())
  })

  it.each(['student', 'fellow'] as const)('gives a %s their own courses only', async (role) => {
    const user = await userOf(world.accounts[role].id)
    const scope = await homeCourseScope(payload, user)
    expect(scope).toEqual({
      reach: 'own',
      courseIds: await readerCourseIds(payload, user),
      ownCourseIds: await readerCourseIds(payload, user),
    })
    expect(scope.courseIds).not.toContain(world.stranger.id)
  })

  it('reads the meetings of its courses as the reader', async () => {
    const admin = await homeMeetings(payload, await userOf(world.accounts.admin.id), 'en')
    const student = await homeMeetings(payload, await userOf(world.accounts.student.id), 'en')
    const coursesOf = (meetings: typeof admin) => new Set(meetings.map(({ courseId }) => courseId))
    expect(coursesOf(admin)).toContain(world.stranger.id)
    expect(coursesOf(student)).not.toContain(world.stranger.id)
    expect(coursesOf(student)).not.toContain(world.owner.id)
  })
})
