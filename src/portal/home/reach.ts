import type { CalendarMeeting } from '@/lib/calendar'
import { courseKindOf } from '@/portal/calendar/portal-items'

/** Whose sessions Home speaks for: the reader's own, or what happens in CILAS. */
export type HomeReach = 'own' | 'cilas'

export type HomeCourseScope = { reach: HomeReach; courseIds: number[]; ownCourseIds: number[] }

/**
 * The portal calendar's Your courses or Other courses kind of a meeting. A
 * scope of the reader's own courses marks none: they would all read the same.
 */
export const courseMarkOf = ({
  reach,
  ownCourseIds,
}: Pick<HomeCourseScope, 'reach' | 'ownCourseIds'>) => {
  const own = new Set(ownCourseIds.map(String))
  return ({ courseId }: Pick<CalendarMeeting, 'courseId'>) =>
    reach === 'own' || courseId === undefined ? undefined : courseKindOf(String(courseId), own)
}
