import config from '@payload-config'
import { getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'
import { PORTAL_PATH } from '@/lib/portal-path'

import { calendarPageData, calendarPlace } from '@/components/calendar/calendar-page-data'
import { ConnectedScheduleActions } from '@/components/space/connected-schedule-actions'
import { localeOf } from '@/i18n/routing'
import type { User } from '@/payload-types'

import { calendarMeetings } from './calendar-meetings'
import { PortalCalendar } from './portal-calendar'
import { MINE, OTHER, portalItems } from './portal-items'

import styles from './calendar-page.module.css'

type Props = {
  user: User
  locale: string
  query: { view?: string; date?: string }
}

/**
 * The reader's calendar (`calendarMeetings`). Courses start as Your courses
 * and Other courses, with Other courses off when the reader has a course of
 * their own to show, except on an admin's calendar of all of CILAS.
 */
export async function PortalCalendarPage({ user, locale, query }: Props) {
  const lang = localeOf(locale)
  const { today, range } = calendarPlace(query)
  const payload = await getPayload({ config })
  const [t, tp, { all, ownIds, hidden }] = await Promise.all([
    getTranslations('Calendar'),
    getTranslations('Portal.calendar'),
    calendarMeetings(payload, user, lang),
  ])
  const { meetings, months, itemsOf, kindsOf } = await calendarPageData(all, range, lang)
  const kinds = {
    ...kindsOf(meetings.filter((m) => m.kind === 'event')),
    [MINE]: { name: tp('yourCourses'), open: t('viewCourse'), swatch: 'neutral' as const },
    [OTHER]: { name: tp('otherCourses'), open: t('viewCourse'), swatch: 'neutral' as const },
  }

  return (
    <div className={styles.page} data-portal-ground>
      <ConnectedScheduleActions>
        <PortalCalendar
          path={`${PORTAL_PATH}/calendar`}
          readOnly
          access={{ mode: 'view', canEdit: false }}
          items={portalItems(itemsOf(meetings), ownIds)}
          range={range}
          today={today}
          kinds={kinds}
          months={months}
          defaultHiddenKinds={hidden}
        />
      </ConnectedScheduleActions>
    </div>
  )
}
