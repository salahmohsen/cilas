import { useTranslations } from 'next-intl'

import { Skeleton } from '@/components/arc/skeleton/skeleton'
import { ControlSkeleton, PageSkeleton } from '@/portal/feedback/page-skeleton'

import styles from './calendar-skeleton.module.css'

const CELLS = Array.from({ length: 35 }, (_, cell) => cell)
const AGENDA = [1, 2, 3]

/**
 * The calendar while it loads: the month and year jump, then the calendar's
 * frame. A wide window shows a month of days and the day's panel; a phone
 * shows the agenda, as the calendar itself does.
 */
export function CalendarSkeleton(): React.JSX.Element {
  const t = useTranslations('Calendar')
  const tPortal = useTranslations('Portal.calendar')
  return (
    <PageSkeleton
      label={tPortal('loading')}
      title={t('title')}
      toolbar={
        <div className={styles.jump}>
          <ControlSkeleton className={styles.month} />
          <ControlSkeleton className={styles.year} />
        </div>
      }
    >
      <div className={styles.frame}>
        <div className={styles.head}>
          <Skeleton className={styles.title} lines={1} />
          <ControlSkeleton className={styles.views} />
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
      </div>
    </PageSkeleton>
  )
}
