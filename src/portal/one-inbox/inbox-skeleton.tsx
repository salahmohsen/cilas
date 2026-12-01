import { useTranslations } from 'next-intl'

import { Skeleton } from '@/components/arc/skeleton/skeleton'

import styles from './one-inbox.module.css'

const ROWS = [1, 2, 3, 4, 5, 6]

/** The Inbox while it loads, in the layout it will have. */
export function InboxSkeleton(): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox')
  return (
    <div className={styles.surface} data-portal-bleed aria-busy="true">
      <p className="sr-only" role="status">
        {t('loading')}
      </p>
      <div className={styles.head} aria-hidden="true">
        <div className={styles.titleRow}>
          <h1>{t('title')}</h1>
        </div>
        <Skeleton className={styles.skeletonLine} lines={1} />
      </div>
      <div className={styles.layout} data-pane="list" aria-hidden="true">
        <div className={styles.listColumn}>
          {ROWS.map((row) => (
            <Skeleton key={row} className={styles.skeletonRow} lines={3} avatar />
          ))}
        </div>
        <div className={styles.itemColumn}>
          <Skeleton className={styles.skeletonRow} lines={2} />
          <Skeleton className={styles.skeletonRow} lines={3} avatar />
          <Skeleton className={styles.skeletonRow} lines={3} avatar />
        </div>
        <div className={styles.detailsColumn}>
          <Skeleton className={styles.skeletonRow} lines={4} />
          <Skeleton className={styles.skeletonRow} lines={4} />
        </div>
      </div>
    </div>
  )
}
