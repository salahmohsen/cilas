import { useTranslations } from 'next-intl'

import { Skeleton } from '@/components/arc/skeleton/skeleton'
import { ControlSkeleton, PageSkeleton } from '@/portal/feedback/page-skeleton'

import type { ListCollection } from './groups'
import styles from './lists.module.css'

const CARDS = [1, 2, 3, 4, 5, 6, 7, 8]

/**
 * A list page while it loads: its header, tabs, search and view switch, then
 * cards in the grid's own shape. Grid is the default view; the address is not
 * known here, so a list or table view shows the grid's frame for that moment.
 */
export function ListSkeleton({ collection }: { collection: ListCollection }): React.JSX.Element {
  const t = useTranslations('Portal')
  return (
    <PageSkeleton
      label={t(`lists.loading.${collection}`)}
      title={t(`document.${collection}`)}
      toolbar={
        <div className={styles.controls}>
          <ControlSkeleton className={styles.skeletonTabs} />
          <div className={styles.tools}>
            <ControlSkeleton className={styles.skeletonSearch} />
            <ControlSkeleton className={styles.skeletonFilter} />
            <div className={styles.toolsEnd}>
              <ControlSkeleton className={styles.skeletonFilter} />
              <ControlSkeleton className={styles.skeletonSwitch} />
            </div>
          </div>
        </div>
      }
    >
      <div className={styles.groups} data-view="grid">
        <div>
          <ul className={styles.rows}>
            {CARDS.map((card) => (
              <li key={card} className={styles.row}>
                <span className={styles.slot} />
                <span className={`${styles.cardActions} ${styles.skeletonActions}`} />
                <div className={styles.body}>
                  <Skeleton lines={3} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </PageSkeleton>
  )
}
