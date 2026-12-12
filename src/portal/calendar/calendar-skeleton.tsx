import { useTranslations } from 'next-intl'

import { Skeleton } from '@/components/arc/skeleton/skeleton'
import { ControlSkeleton, PageSkeleton } from '@/portal/feedback/page-skeleton'

import page from './calendar-page.module.css'
import styles from './calendar-skeleton.module.css'

const CELLS = Array.from({ length: 35 }, (_, cell) => cell)
const AGENDA = [1, 2, 3]

/**
 * The calendar while it loads, flush on the ground as the calendar is: the
 * toolbar band with the month and year jump and the views, the colour key's
 * band, then the days. A wide window shows a month of days and the day's
 * panel; a phone shows the agenda, as the calendar itself does.
 */
export function CalendarSkeleton(): React.JSX.Element {
  const t = useTranslations('Calendar')
  const tPortal = useTranslations('Portal.calendar')
  return (
    <div className={page.page} data-portal-ground>
      <PageSkeleton label={tPortal('loading')} title={t('title')}>
        <div className={styles.toolbar}>
          <ControlSkeleton className={styles.jump} />
          <ControlSkeleton className={styles.views} />
        </div>
        <div className={styles.legend}>
          <Skeleton className={styles.key} lines={1} />
        </div>
        <div className={styles.body}>
          <div className={styles.month}>
            {CELLS.map((cell) => (
              <div key={cell} className={styles.day} />
            ))}
          </div>
          <div className={styles.agenda}>
            {AGENDA.map((day) => (
              <Skeleton key={day} lines={3} />
            ))}
          </div>
          <div className={styles.details}>
            <Skeleton lines={2} />
          </div>
        </div>
      </PageSkeleton>
    </div>
  )
}
