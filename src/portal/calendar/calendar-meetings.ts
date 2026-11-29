import type { Payload } from 'payload'

import { getCachedCalendarItems } from '@/api/calendar.api'
import type { Locale } from '@/i18n/routing'
import type { User } from '@/payload-types'
import { homeCourseScope, homeMeetings } from '@/portal/home/scope'

import { mergeMeetings, ownCourseIdsOf, presetHidden } from './portal-items'

/**
 * What the reader's calendar shows: the public courses and events from the
 * cached list, with the meetings of Home's course scope, read for this reader
 * beside it, never inside it. So the calendar holds every session Home names.
 * A calendar that speaks for CILAS starts with nothing hidden.
 */
export const calendarMeetings = async (payload: Payload, user: User, locale: Locale) => {
  const [publicList, { reach, ownCourseIds }, scoped] = await Promise.all([
    getCachedCalendarItems(locale),
    homeCourseScope(payload, user),
    homeMeetings(payload, user, locale),
  ])
  const own = new Set(ownCourseIds)
  const ownIds = ownCourseIdsOf(
    scoped.filter(({ courseId }) => courseId !== undefined && own.has(courseId)),
  )
  return {
    all: mergeMeetings(publicList, scoped),
    ownIds,
    hidden: reach === 'own' ? presetHidden(ownIds) : [],
  }
}
