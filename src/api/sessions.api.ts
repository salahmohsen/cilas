import { otherLocale, type Locale } from '@/i18n/routing'
import { sessionsInOrder } from '@/lib/meetings'
import type { Reader } from '@/lib/reader'
import { relId } from '@/lib/relation'
import type { Payload, PayloadRequest } from 'payload'
import type { Session } from '@/payload-types'

/**
 * The sessions of each course, in order (ADR 0011): what `lib/meetings.ts`
 * reads to number, date and summarise them. One query for all the courses.
 * Read as `reader`: a draft course's sessions only reach its fellows and
 * admins, as its page does. `'all'` reads every session, for a caller that
 * gated the course itself (a course space's membership layer reads its
 * course that way). `req` is a snapshot's request (`inSnapshot`). Every course asked for has an entry, empty when it has
 * no session the reader may see.
 */
export const getCourseSessions = async (
  payload: Payload,
  courses: readonly number[],
  { locale, reader, req }: { locale: Locale; reader: Reader | 'all'; req?: PayloadRequest },
): Promise<Map<number, Session[]>> => {
  const byCourse = new Map<number, Session[]>(courses.map((id) => [id, []]))
  if (!courses.length) return byCourse
  const { docs } = await payload.find({
    collection: 'sessions',
    where: { course: { in: [...courses] } },
    depth: 0,
    pagination: false,
    // A stable order to start from: `sessionsInOrder` keeps it for ties.
    sort: 'id',
    ...(reader === 'all' ? { overrideAccess: true } : { overrideAccess: false, user: reader }),
    locale,
    fallbackLocale: otherLocale(locale),
    req,
  })
  for (const session of docs) byCourse.get(Number(relId(session.course)))?.push(session)
  for (const [id, list] of byCourse) byCourse.set(id, sessionsInOrder(list))
  return byCourse
}
