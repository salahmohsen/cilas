import { Badge } from '@/components/arc/badge/badge'
import { statusBadge, type StatusBadge, type StatusKey } from '@/lib/review-status'

import styles from './status-tags.module.css'
import { STATUS_ICONS } from './status-icons'

type Translate = (key: StatusBadge['labelKey']) => string

/**
 * One status tag: a hairline tag in ink, its tone only on the icon beside the
 * word that says the same. A `<span>`, so it fits phrasing content such as a
 * card's meta line or Arc Alert's paragraph.
 */
export function StatusTag({ badge, t }: { badge: StatusBadge; t: Translate }) {
  const Icon = STATUS_ICONS[badge.icon]
  return (
    <Badge
      className={styles.tag}
      tone={badge.tone}
      size="sm"
      icon={<Icon size={12} strokeWidth={2} aria-hidden="true" />}
      data-status-badge
    >
      {t(badge.labelKey)}
    </Badge>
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
