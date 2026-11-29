import { cairoDay, cairoInstant } from '@/lib/cairo-day'
import { byTime, type CalendarMeeting } from '@/lib/calendar'

/**
 * Whether a meeting is still ahead of `now`. A meeting with a start time is
 * ahead until that instant, so one earlier today is not. A meeting with no
 * start time lasts its whole Cairo day.
 */
const aheadOf = (now: Date) => {
  const today = cairoDay(now)
  return ({ cancelled, date, start }: CalendarMeeting) => {
    if (cancelled) return false
    const instant = start ? cairoInstant(date, start) : null
    return instant ? new Date(instant) >= now : today !== null && date >= today
  }
}

/** Whether `later`, which does not start before `first`, meets while `first` does. A meeting with no end time shares only its start. */
const atTheSameTime = (first: CalendarMeeting, later: CalendarMeeting) =>
  later.date === first.date &&
  (later.start === first.start ||
    Boolean(
      first.start &&
      first.end &&
      later.start &&
      later.end &&
      later.start < first.end &&
      later.end > first.start,
    ))

export type MeetingGroup = [CalendarMeeting, ...CalendarMeeting[]]

/**
 * The next meeting ahead of `now` and every other one at the same time as it,
 * by start and then title. `meetings` is in date order.
 */
export const upcomingGroup = (
  meetings: readonly CalendarMeeting[],
  now: Date,
  locale: string,
): MeetingGroup | null => {
  const ahead = meetings
    .filter(aheadOf(now))
    .sort((a, b) => byTime(a, b) || a.title.localeCompare(b.title, locale))
  const [next, ...later] = ahead
  if (!next) return null
  // The group is measured against the meeting it shows first.
  return [next, ...later.filter((meeting) => atTheSameTime(next, meeting))]
}
