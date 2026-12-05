import { useTranslations } from 'next-intl'

import { Skeleton } from '@/components/arc/skeleton/skeleton'
import { ControlSkeleton, PageSkeleton } from '@/portal/feedback/page-skeleton'

import type { ListCollection } from './groups'
import styles from './lists.module.css'

const ROWS = [1, 2, 3, 4, 5, 6]

/** A list page while it loads: its header, tabs, search and view switch, then rows in their own shape. */
export function ListSkeleton({ collection }: { collection: ListCollection }): React.JSX.Element {
  const t = useTranslations('Portal')
  return (
    <PageSkeleton
      label={t(`lists.loading.${collection}`)}
      title={t(`document.${collection}`)}
      toolbar={
        <div className={styles.controls}>
          <ControlSkeleton className={styles.skeletonTabs} />
          <div className={styles.controlsEnd}>
            <ControlSkeleton className={styles.skeletonSearch} />
            <ControlSkeleton className={styles.skeletonSwitch} />
          </div>
        </div>
      }
    >
      <div className={styles.groups}>
        <div>
          <Skeleton className={styles.skeletonHeading} lines={1} />
          <ul className={styles.rows}>
            {ROWS.map((row) => (
              <li key={row} className={styles.row}>
                <span className={styles.slot} />
                <div className={styles.body}>
                  <Skeleton lines={4} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </PageSkeleton>
  )
}
