import { cache } from 'react'
import type { Payload } from 'payload'

import { adminViewOf } from '@/access'
import { getReaderCalendarItems } from '@/api/calendar.api'
import type { Locale } from '@/i18n/routing'
import type { CalendarMeeting } from '@/lib/calendar'
import { readerCourseIds } from '@/lib/reader-courses'
import type { User } from '@/payload-types'

import type { HomeCourseScope } from './reach'

/** Every course the account may read, drafts and private tiers included. A gated read: access decides. */
const readableCourseIds = async (payload: Payload, user: User): Promise<number[]> => {
  const { docs } = await payload.find({
    collection: 'courses',
    select: { slug: true },
    depth: 0,
    pagination: false,
    user,
    overrideAccess: false,
  })
  return docs.map((course) => course.id)
}

/**
 * The courses that Home and the sidebar's Next session speak for. An admin's
 * Home answers "what happens in CILAS", so it takes every course the admin can
 * read. Anyone else's takes their own courses.
 */
export const homeCourseScope = cache(
  async (payload: Payload, user: User): Promise<HomeCourseScope> => {
    const ownCourseIds = await readerCourseIds(payload, user)
    return adminViewOf(user) === 'admin'
      ? { reach: 'cilas', courseIds: await readableCourseIds(payload, user), ownCourseIds }
      : { reach: 'own', courseIds: ownCourseIds, ownCourseIds }
  },
)

/** The meetings of Home's courses, in date order. One read for each request: the shell and Home share it. */
export const homeMeetings = cache(
  async (payload: Payload, user: User, locale: Locale): Promise<CalendarMeeting[]> =>
    getReaderCalendarItems(payload, locale, user, (await homeCourseScope(payload, user)).courseIds),
)
