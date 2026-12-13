import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { readerCourseIds } from '@/lib/reader-courses'
import config from '@/payload.config'
import type { User } from '@/payload-types'

import { createTracker, uniq } from '../../../testing/payload.fixture'
import { calendarWorld, type CalendarWorld } from '../../../testing/portal-calendar.fixture'
import { holdSpacesMode } from '../../../testing/portal.fixture'
import { nextSession } from './next-session'
import { homeCourseScope, homeMeetings } from './scope'
import { upcomingGroup } from './upcoming'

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

const meet = async (
  course: number,
  title: string,
  meeting: { date: string; start_time?: string; end_time?: string },
) =>
  track(
    'sessions',
    await payload.create({
      collection: 'sessions',
      data: { course, title, meetings: [meeting] },
      overrideAccess: true,
    }),
  )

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
    expect(await nextSession(payload, user, 'en')).toMatchObject([
      { date: '2034-10-05' },
      { date: '2034-10-05' },
    ])
  })

  it('links a reader who has the room to the room', async () => {
    const user = await userOf(world.accounts.student.id)
    const group = await nextSession(payload, user, 'en')
    expect(group?.map(({ link }) => link?.href).toSorted()).toEqual(
      [world.course.path, world.otherCourse.path].toSorted(),
    )
  })

  it('returns null without a course', async () => {
    expect(await nextSession(payload, await userOf(world.loners.student.id), 'en')).toBeNull()
  })

  it('gives an admin with no course the next session in CILAS', async () => {
    const group = await nextSession(payload, await userOf(world.accounts.admin.id), 'en')
    expect(group).not.toBeNull()
    expect(group![0].date <= '2034-10-05').toBe(true)
  })

  const titlesFor = async (role: 'admin' | 'student') =>
    (await nextSession(payload, await userOf(world.accounts[role].id), 'en'))?.map(
      ({ sessionTitle }) => sessionTitle,
    )
  const adminTitlesOn = async (date: string) => {
    const meetings = await homeMeetings(payload, await userOf(world.accounts.admin.id), 'en')
    const onThatDay = meetings.filter((meeting) => meeting.date === date)
    return upcomingGroup(onThatDay, new Date(), 'en')?.map(({ sessionTitle }) => sessionTitle)
  }

  it('groups the meetings that overlap the next one, from each reader’s scope', async () => {
    const date = '2033-03-01'
    const [first, second] = world.portalCourses
    await meet(first, 'Opens', { date, start_time: '18:00', end_time: '20:00' })
    await meet(second, 'Overlaps', { date, start_time: '19:00', end_time: '21:00' })
    await meet(world.stranger.id, 'Elsewhere', { date, start_time: '19:30', end_time: '20:30' })
    await meet(world.communityCourse.id, 'Follows', {
      date,
      start_time: '20:00',
      end_time: '21:00',
    })

    expect(await adminTitlesOn(date)).toEqual(['Opens', 'Overlaps', 'Elsewhere'])
    expect(await titlesFor('student')).toEqual(['Opens', 'Overlaps'])
  })

  it('groups all-day meetings, which have no end, with each other only', async () => {
    const date = '2033-02-01'
    const [first, second] = world.portalCourses
    await meet(first, 'All day', { date })
    await meet(second, 'Also all day', { date })
    await meet(world.communityCourse.id, 'Evening', {
      date,
      start_time: '18:00',
      end_time: '19:00',
    })

    expect((await titlesFor('student'))?.toSorted()).toEqual(['All day', 'Also all day'])
  })
})

describe('homeCourseScope', () => {
  const meetingEveryDay = () => [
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

  const endedCourse = async () => {
    const course = track(
      'courses',
      await payload.create({
        collection: 'courses',
        data: {
          title: uniq('Ended course'),
          slug: uniq('ended-course'),
          tier: 'community',
          fellows: [world.teacher2.person!],
          registration: { mode: 'closed' },
          _status: 'draft',
        },
        draft: true,
        locale: 'en',
        overrideAccess: true,
      }),
    )
    await meet(course.id, 'Long ago', { date: '2000-01-01' })
    return course.id
  }

  it('gives an admin every course that meets from this week on, drafts and private tiers included', async () => {
    const ended = await endedCourse()
    const scope = await homeCourseScope(payload, await userOf(world.accounts.admin.id))
    expect(scope.reach).toBe('cilas')
    expect(scope.courseIds).toEqual(expect.arrayContaining(meetingEveryDay()))
    expect(scope.courseIds).not.toContain(ended)
  })

  it('numbers an admin’s sessions among all of the course’s, past ones too', async () => {
    await meet(world.pending.id, 'Before this week', { date: '2000-01-02' })
    const meetings = await homeMeetings(payload, await userOf(world.accounts.admin.id), 'en')
    expect(
      meetings
        .filter(({ courseId }) => courseId === world.pending.id)
        .map(({ sessionTitle, session }) => [sessionTitle, session]),
    ).toEqual([
      ['Before this week', 1],
      [world.pending.session, 2],
    ])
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
