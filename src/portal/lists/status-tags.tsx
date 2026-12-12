import { Badge, type BadgeProps } from '@/components/arc/badge/badge'
import { statusBadge, type StatusBadge, type StatusKey } from '@/lib/review-status'

import styles from './status-tags.module.css'
import { STATUS_ICONS } from './status-icons'

type Translate = (key: StatusBadge['labelKey']) => string

/**
 * A quiet tag: a hairline tag in ink, its tone only on the icon beside the
 * word that says the same. A `<span>`, so it fits phrasing content such as a
 * card's meta line or Arc Alert's paragraph.
 */
export function QuietTag(props: Omit<BadgeProps, 'className' | 'size'>) {
  return <Badge {...props} className={styles.tag} size="sm" data-status-badge />
}

/** One status tag of a list item. */
export function StatusTag({ badge, t }: { badge: StatusBadge; t: Translate }) {
  const Icon = STATUS_ICONS[badge.icon]
  return (
    <QuietTag tone={badge.tone} icon={<Icon size={12} strokeWidth={2} aria-hidden="true" />}>
      {t(badge.labelKey)}
    </QuietTag>
  )
}

/** Every status tag of a key: what state an item is in, and on a live item what changed last. The side panel and the review banner show these; a card shows `leadBadge` alone. */
export function StatusTags({ statusKey, t }: { statusKey: StatusKey; t: Translate }) {
  return (
    <span className={styles.tags}>
      {statusBadge(statusKey).map((badge) => (
        <StatusTag key={badge.labelKey} badge={badge} t={t} />
      ))}
    </span>
  )
}
