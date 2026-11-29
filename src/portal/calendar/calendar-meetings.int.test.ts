import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { loadedRange } from '@/components/calendar/calendar-url'
import { addDays, cairoDay } from '@/lib/cairo-day'
import { relId } from '@/lib/relation'
import config from '@/payload.config'
import type { User } from '@/payload-types'

import { runInRequest } from '../../../testing/next-request.test-utils'
import { createTracker, uniq } from '../../../testing/payload.fixture'
import {
  calendarCourse,
  calendarWorld,
  type CalendarCourse,
  type CalendarWorld,
} from '../../../testing/portal-calendar.fixture'
import { holdSpacesMode } from '../../../testing/portal.fixture'
import { calendarMeetings } from './calendar-meetings'
import { courseKindOf, MINE, OTHER } from './portal-items'

let payload: Payload
const { track, cleanup } = createTracker()
let world: CalendarWorld
let ended: CalendarCourse
const lastMonth = addDays(`${cairoDay(new Date())!.slice(0, 7)}-01`, -15)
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
  const { cycle } = await payload.findByID({
    collection: 'courses',
    id: world.communityCourse.id,
    depth: 0,
    overrideAccess: true,
  })
  ended = await calendarCourse(payload, track, {
    title: 'Calendar ended',
    tier: 'community',
    status: 'published',
    cycle: Number(relId(cycle)),
    fellow: world.teacher2.person!,
    day: lastMonth,
    enrolled: { account: world.accounts.student, status: 'accepted' },
  })
  for (const course of [world.communityCourse, ended])
    track(
      'enrollments',
      await payload.create({
        collection: 'enrollments',
        data: { person, course: course.id, status: 'accepted', source: 'admin' },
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

const calendarOf = async (id: number) => {
  const user = (await payload.findByID({
    collection: 'users',
    id,
    depth: 0,
    overrideAccess: true,
  })) as User
  return (await runInRequest(() => calendarMeetings(payload, user, 'en'))).result
}

const kindsFor = async (role: 'admin' | 'student') => {
  const result = await calendarOf(world.accounts[role].id)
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

  it.each([
    ['a student', () => world.accounts.student.id],
    ['its fellow', () => world.teacher2.id],
    ['an admin who takes it', () => world.accounts.admin.id],
  ])('keeps last month’s session of an ended private course for %s', async (_who, id) => {
    const { all, ownIds } = await calendarOf(id())
    const { from, to } = loadedRange(lastMonth)
    const loaded = all.filter(({ date }) => date >= from && date <= to)
    expect(loaded.filter((meeting) => meeting.sessionTitle === ended.session)).toEqual([
      expect.objectContaining({ date: lastMonth, courseId: ended.id }),
    ])
    expect(courseKindOf(String(ended.id), ownIds)).toBe(MINE)
  })
})
