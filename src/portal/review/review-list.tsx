import { useFormatter, useTranslations } from 'next-intl'

import { Badge } from '@/components/arc/badge/badge'
import { Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { reviewPath } from '@/lib/reviewed-collections'
import { statusBadge } from '@/lib/review-status'
import { titleOf } from '@/lib/title-of'
import { STATUS_ICONS } from '@/portal/lists/status-icons'

import { PendingRow } from './pending-row'
import { reviewKey } from './review-key'
import type { AdminReviewRow } from './review-rows'
import styles from './review.module.css'

const DAY = 86_400_000

/**
 * The To review list, oldest first. Each row is a container: its title is the
 * one link (to the row's pane), then who owns it and how long it waits, and
 * its status badges. The list is server-rendered; only `PendingRow` is client,
 * because a decided row shows its undo line from the pending store.
 */
export function ReviewList({
  rows,
  selected,
  now,
  locale,
}: {
  rows: readonly AdminReviewRow[]
  /** The row whose pane shows, as `reviewKey` writes it. */
  selected: string | null
  now: Date
  locale: Locale
}): React.JSX.Element {
  const t = useTranslations('Portal')
  const format = useFormatter()
  return (
    <ol className={styles.reviewList} aria-label={t('review.listLabel')} data-review-list>
      {rows.map((row) => {
        const key = reviewKey(row.collection, row.id)
        const title = titleOf(row.title, locale) ?? t('document.untitled')
        const days = Math.floor((now.getTime() - new Date(row.since).getTime()) / DAY)
        const meta = [
          row.owners.length > 0 && format.list(row.owners),
          days < 1 ? t('lists.meta.waitingToday') : t('lists.meta.waiting', { days }),
        ].filter((part): part is string => Boolean(part))
        const isSelected = key === selected
        return (
          <PendingRow
            key={key}
            itemKey={key}
            label={title}
            path={reviewPath(row.collection, row.id)}
            selected={isSelected}
          >
            <span className={styles.slot} data-slot aria-hidden="true" />
            <div className={styles.rowBody}>
              <Link
                href={reviewPath(row.collection, row.id)}
                className={styles.rowTitle}
                aria-current={isSelected ? 'true' : undefined}
                data-review-link={key}
              >
                <span className={styles.rowTitleText}>
                  <bdi>{title}</bdi>
                </span>
              </Link>
              <p className={styles.rowMeta} data-meta>
                {meta.join(' · ')}
              </p>
              <div className={styles.rowBadges}>
                {statusBadge(row.key).map((badge) => {
                  const Icon = STATUS_ICONS[badge.icon]
                  return (
                    <Badge
                      key={badge.labelKey}
                      tone={badge.tone}
                      size="sm"
                      icon={<Icon size={12} strokeWidth={2} aria-hidden="true" />}
                      data-status-badge
                    >
                      {t(badge.labelKey)}
                    </Badge>
                  )
                })}
              </div>
            </div>
          </PendingRow>
        )
      })}
    </ol>
  )
}
