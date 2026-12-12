import { localeOf } from '@/i18n/routing'
import { pageAlternates } from '@/lib/seo'
import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'

import { getPayload } from 'payload'
import config from '@payload-config'
import { publicCalendarAccess } from '@/api/public-calendar.api'
import { getCalendarItems, getCachedCalendarItems } from '@/api/calendar.api'
import { calendarPageData, calendarPlace } from '@/components/calendar/calendar-page-data'
import { PublicSiteCalendar } from '@/components/calendar/public-site-calendar'
import { ConnectedScheduleActions } from '@/components/space/connected-schedule-actions'

type Props = {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ view?: string; date?: string; edit?: string }>
}

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale()
  const t = await getTranslations('Calendar')
  return {
    alternates: pageAlternates('/calendar', locale),
    title: t('metaTitle'),
    description: t('intro'),
  }
}

/**
 * The calendar: courses' meetings and events, by month, week, day or as an
 * agenda, for every visitor. The view and day are in the URL
 * (`?view=week&date=2026-03-07`), so every view can be linked to and the
 * browser's back button works. The server renders the days around the day
 * asked for, so the first view is in the HTML.
 */
export default async function CalendarPage({ params, searchParams }: Props) {
  const [{ locale }, query] = await Promise.all([params, searchParams])
  const lang = localeOf(locale)
  const { today, range } = calendarPlace(query)
  const access = await publicCalendarAccess(query.edit === '1', lang, range)
  const all =
    access.mode === 'edit'
      ? await getCalendarItems(await getPayload({ config }), lang)
      : await getCachedCalendarItems(lang)
  const { meetings, months, itemsOf, kindsOf } = await calendarPageData(all, range, lang)
  // An edited course's kind is in the legend even on days it does not meet.
  const kinds = kindsOf([
    ...(access.mode === 'edit'
      ? access.items.map((item) => ({ kind: 'course' as const, type: item.kind.slice(7) }))
      : []),
    ...meetings,
  ])

  return (
    <ConnectedScheduleActions>
      <PublicSiteCalendar
        access={access}
        items={itemsOf(
          access.mode === 'edit' ? meetings.filter((m) => m.kind === 'event') : meetings,
        )}
        range={range}
        today={today}
        kinds={kinds}
        months={months}
        path="/calendar"
      />
    </ConnectedScheduleActions>
  )
}
