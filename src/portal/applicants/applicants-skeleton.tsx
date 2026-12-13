import { useTranslations } from 'next-intl'
import type { CSSProperties } from 'react'

import { Skeleton } from '@/components/arc/skeleton/skeleton'
import board from '@/components/board/ui/board.module.css'
import { ControlSkeleton, PageSkeleton } from '@/portal/feedback/page-skeleton'

import styles from './applicants.module.css'

/** Cards per column while the board loads: Waiting, Accepted, Declined. */
const COLUMNS = [2, 3, 1]

/** The applicants board while it loads: the header, the search and filters, then three columns of cards. */
export function ApplicantsSkeleton(): React.JSX.Element {
  const t = useTranslations('Portal.applicants')
  return (
    <PageSkeleton
      label={t('loading')}
      title={t('title')}
      toolbar={
        <div className={styles.tools}>
          <ControlSkeleton className={styles.skeletonSearch} />
          <ControlSkeleton className={styles.skeletonFilter} />
          <ControlSkeleton className={styles.skeletonFilter} />
          <ControlSkeleton className={styles.skeletonFilter} />
          <ControlSkeleton className={styles.skeletonGroup} />
        </div>
      }
    >
      <div className={styles.boardArea}>
        <div
          className={`${board.scroller} ${styles.skeletonBoard}`}
          style={{ '--board-columns': COLUMNS.length } as CSSProperties}
        >
          {COLUMNS.map((cards, column) => (
            <div key={column} className={styles.skeletonColumn}>
              <Skeleton className={styles.skeletonHeading} lines={1} />
              <div className={styles.skeletonWell}>
                {Array.from({ length: cards }, (_, card) => (
                  <Skeleton key={card} className={styles.skeletonCard} lines={3} />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </PageSkeleton>
  )
}
