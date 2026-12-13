import { byTime, type CalendarMeeting } from '@/lib/calendar'
import type { CalendarItem } from '@/lib/calendar-items'

export const MINE = 'course:mine'
export const OTHER = 'course:other'

/** A course's look in the tower: its type's ink, and its bar only when it is the reader's own. */
export const courseLookOf = (
  kind: typeof MINE | typeof OTHER,
  { tone, edge }: Pick<CalendarItem, 'tone' | 'edge'>,
): Pick<CalendarItem, 'tone' | 'edge'> => (kind === MINE ? { tone, edge } : { tone })

/**
 * One copy of each session: the reader's own meetings, then the public ones
 * whose session is not among them. The own copy wins because it is read fresh,
 * and the public list can be up to an hour old.
 */
export const mergeMeetings = (
  publicList: readonly CalendarMeeting[],
  own: readonly CalendarMeeting[],
): CalendarMeeting[] => {
  const sessions = new Set(own.flatMap((meeting) => meeting.sessionId ?? []))
  return [
    ...own,
    ...publicList.filter((meeting) => !meeting.sessionId || !sessions.has(meeting.sessionId)),
  ].sort(byTime)
}

/** Which of the portal's two course kinds a course is for this reader. */
export const courseKindOf = (courseId: string, ownCourseIds: ReadonlySet<string>) =>
  ownCourseIds.has(courseId) ? MINE : OTHER

const rankOf = (item: CalendarItem, ownCourseIds: ReadonlySet<string>) =>
  item.parentId === undefined ? 2 : ownCourseIds.has(item.parentId) ? 0 : 1

/**
 * The portal's kinds: a course item is Your courses or Other courses, with
 * `courseLookOf`'s look, and an event keeps its own kind and look. So the bar
 * tells them apart: solid for your course, none for another, double for an
 * event. The order is Your courses, Other courses, then
 * events, each in its input order, so the legend lists them so.
 */
export const portalItems = (
  items: readonly CalendarItem[],
  ownCourseIds: ReadonlySet<string>,
): CalendarItem[] =>
  items
    .map((item): CalendarItem => {
      if (item.parentId === undefined) return item
      const kind = courseKindOf(item.parentId, ownCourseIds)
      const { tone: _tone, edge: _edge, ...rest } = item
      return { ...rest, kind, ...courseLookOf(kind, item) }
    })
    .toSorted((a, b) => rankOf(a, ownCourseIds) - rankOf(b, ownCourseIds))

/** The courses the reader's gated read returned meetings for. */
export const ownCourseIdsOf = (own: readonly CalendarMeeting[]): Set<string> =>
  new Set(
    own.flatMap((meeting) => (meeting.courseId === undefined ? [] : [String(meeting.courseId)])),
  )

/** The kinds that start hidden: Other courses, once the reader has a course of their own to show. */
export const presetHidden = (ownCourseIds: ReadonlySet<string>): string[] =>
  ownCourseIds.size ? [OTHER] : []
