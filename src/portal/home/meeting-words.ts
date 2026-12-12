import type { Locale } from '@/i18n/routing'
import { CAIRO } from '@/lib/cairo-day'
import type { CalendarMeeting } from '@/lib/calendar'
import { numberingSystemOf } from '@/lib/digits'

/** A Cairo date or time in the reader's language and digits. */
export const cairoFormat = (locale: Locale, options: Intl.DateTimeFormatOptions, at: Date) =>
  new Intl.DateTimeFormat(locale, {
    ...options,
    timeZone: CAIRO,
    numberingSystem: numberingSystemOf(locale),
  }).format(at)

/** The date line's parts per language: short in English ("Tue · 08 Dec"), whole words in Arabic. */
const MASTHEAD_PARTS: Record<Locale, Intl.DateTimeFormatOptions> = {
  en: { weekday: 'short', day: '2-digit', month: 'short' },
  ar: { weekday: 'long', day: 'numeric', month: 'long' },
}

/** Home's date line: the Cairo weekday, day and month, then the city, in the reader's language and digits. */
export const mastheadDate = (locale: Locale, at: Date, city: string): string => {
  const { weekday, day, month } = MASTHEAD_PARTS[locale]
  const part = (options: Intl.DateTimeFormatOptions) => cairoFormat(locale, options, at)
  return `${part({ weekday })} · ${part({ day })} ${part({ month })} · ${city}`
}

/** The session's own title, else "Session N", else the course or event title. */
export const meetingHeading = (
  meeting: Pick<CalendarMeeting, 'title' | 'session' | 'sessionTitle'>,
  sessionNumber: (number: number) => string,
) =>
  meeting.sessionTitle ??
  (meeting.session === undefined ? meeting.title : sessionNumber(meeting.session))
