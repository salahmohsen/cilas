import { cache } from 'react'
import type { Payload } from 'payload'

import type { Locale } from '@/i18n/routing'
import type { CalendarMeeting } from '@/lib/calendar'
import { mySpaces } from '@/lib/spaces-data'
import type { User } from '@/payload-types'

import { homeMeetings } from './scope'
import { sessionLink, type SessionLink } from './session-link'
import { upcomingGroup } from './upcoming'

export type NextSession = Pick<
  CalendarMeeting,
  'key' | 'title' | 'session' | 'sessionTitle' | 'date' | 'start' | 'cover'
> & { link: SessionLink | null }

/** The next session, then every other one at the same time. */
export type NextGroup = [NextSession, ...NextSession[]]

/**
 * The reader's rooms, or null when they cannot be read. `mySpaces` is already
 * started by the layout; here a failure only costs the room link and the
 * community check, never the card. Cached, so a failure logs once.
 */
export const roomsOf = cache(async (payload: Payload, user: User, locale: Locale) => {
  try {
    return await mySpaces(payload, user, locale)
  } catch (error) {
    payload.logger.error({ err: error, msg: 'home: the reader’s spaces could not be read' })
    return null
  }
})

export async function nextSession(
  payload: Payload,
  user: User,
  locale: Locale,
): Promise<NextGroup | null> {
  const [meetings, rooms] = await Promise.all([
    homeMeetings(payload, user, locale),
    roomsOf(payload, user, locale),
  ])
  const group = upcomingGroup(meetings, new Date(), locale)
  if (!group) return null

  const shown = (meeting: CalendarMeeting): NextSession => {
    const { key, title, session, sessionTitle, date, start, cover } = meeting
    const link = sessionLink(meeting, rooms, locale)
    return { key, title, session, sessionTitle, date, start, cover, link }
  }
  const [first, ...others] = group
  return [shown(first), ...others.map(shown)]
}
