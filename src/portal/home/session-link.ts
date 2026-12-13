import type { Locale } from '@/i18n/routing'
import type { CalendarMeeting } from '@/lib/calendar'
import { relId } from '@/lib/relation'
import type { mySpaces } from '@/lib/spaces-data'

type Rooms = Pick<Awaited<ReturnType<typeof mySpaces>>, 'courses'>

/** Where a meeting opens: the reader's room, or the course or event page on the site. */
export type SessionLink = { href: string; opens: 'room' | CalendarMeeting['kind'] }

/** The room when the reader has one; else the meeting's page on the site; else nothing to open. */
export const sessionLink = (
  { courseId, kind, href }: Pick<CalendarMeeting, 'courseId' | 'kind' | 'href'>,
  rooms: Rooms | null,
  locale: Locale,
): SessionLink | null => {
  const room = rooms?.courses.find(({ space }) => relId(space.course) === courseId)?.href
  if (room) return { href: room, opens: 'room' }
  return href ? { href: `/${locale}${href}`, opens: kind } : null
}
