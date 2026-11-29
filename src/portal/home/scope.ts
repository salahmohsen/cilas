import { cache } from 'react'
import type { Payload } from 'payload'

import { adminViewOf } from '@/access'
import { getReaderCalendarItems } from '@/api/calendar.api'
import type { Locale } from '@/i18n/routing'
import { cairoDay } from '@/lib/cairo-day'
import { weekStart, type CalendarMeeting } from '@/lib/calendar'
import { relId } from '@/lib/relation'
import type { User } from '@/payload-types'
import { ownCourseIdsFor, readerMeetings } from '@/portal/calendar/reader-meetings'

import type { HomeCourseScope } from './reach'

/** The courses `user` may read that have a session on `day` or later, drafts and private tiers included. A gated read: access decides. */
const courseIdsMeetingSince = async (
  payload: Payload,
  user: User,
  day: string,
): Promise<number[]> => {
  const { docs } = await payload.find({
    collection: 'sessions',
    where: { 'meetings.date': { greater_than_equal: day } },
    select: { course: true },
    depth: 0,
    pagination: false,
    user,
    overrideAccess: false,
  })
  return docs.flatMap((session) => {
    const id = relId(session.course)
    return typeof id === 'number' ? [id] : []
  })
}

/**
 * The courses that Home, the sidebar's Next session and the portal calendar
 * speak for. An admin's answer "what happens in CILAS": every course the admin
 * can read that meets this week or later, with the admin's own courses.
 * Anyone else's hold their own courses.
 *
 * The admin bound is by course, never by session: a course's sessions are
 * numbered by their place among all of them. It keeps the cost of a portal
 * page from growing with every course CILAS has ever taught.
 */
export const homeCourseScope = cache(
  async (payload: Payload, user: User): Promise<HomeCourseScope> => {
    if (adminViewOf(user) !== 'admin') {
      const ownCourseIds = await ownCourseIdsFor(payload, user)
      return { reach: 'own', courseIds: ownCourseIds, ownCourseIds }
    }
    const [ownCourseIds, meeting] = await Promise.all([
      ownCourseIdsFor(payload, user),
      courseIdsMeetingSince(payload, user, weekStart(cairoDay(new Date())!)),
    ])
    return { reach: 'cilas', courseIds: [...new Set([...ownCourseIds, ...meeting])], ownCourseIds }
  },
)

/** The meetings of the scope's courses, in date order. One read for each request: the shell, Home and the calendar share it. */
export const homeMeetings = cache(
  async (payload: Payload, user: User, locale: Locale): Promise<CalendarMeeting[]> => {
    const { reach, courseIds } = await homeCourseScope(payload, user)
    return reach === 'own'
      ? readerMeetings(payload, user, locale)
      : getReaderCalendarItems(payload, locale, user, courseIds)
  },
)
