import { getTranslations } from 'next-intl/server'

import type { Locale } from '@/i18n/routing'
import { cairoDay } from '@/lib/cairo-day'
import type { CalendarMeeting } from '@/lib/calendar'

import { loadedRange, readCalendarUrl, type DayRange } from './calendar-url'
import { publicItems, publicKinds } from './public-items'

/** Where a calendar page opens: today in Cairo, and the days around the day its URL asks for. */
export const calendarPlace = (query: { view?: string; date?: string }) => {
  const today = cairoDay(new Date())!
  return { today, range: loadedRange(readCalendarUrl(query, today).day) }
}

/**
 * What a calendar page shows of its meetings, `all`: the meetings of the days
 * loaded, the months that hold any, and the words that make meetings into the
 * calendar's items and kinds. The site's calendar and the tower's share it.
 */
export async function calendarPageData(
  all: readonly CalendarMeeting[],
  range: DayRange,
  locale: Locale,
) {
  const [t, tf] = await Promise.all([getTranslations('Calendar'), getTranslations('Study.filters')])
  return {
    meetings: all.filter((m) => m.date >= range.from && m.date <= range.to),
    months: [...new Set(all.map((m) => m.date.slice(0, 7)))],
    itemsOf: (meetings: readonly CalendarMeeting[]) =>
      publicItems(meetings, {
        locale,
        session: (n) => t('session', { n }),
        materials: (count) => t('sessionMaterials', { count }),
        activities: (count) => t('sessionActivities', { count }),
      }),
    kindsOf: (meetings: readonly Pick<CalendarMeeting, 'kind' | 'type'>[]) =>
      publicKinds(meetings, {
        course: (type) => tf(`types.${type}`),
        event: (type) => t(`eventTypes.${type}`),
        viewCourse: t('viewCourse'),
        viewEvent: t('viewEvent'),
      }),
  }
}
