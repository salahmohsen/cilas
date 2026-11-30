import { useTranslations } from 'next-intl'

import { Alert, type AlertTone } from '@/components/arc/alert/alert'
import { Badge } from '@/components/arc/badge/badge'
import { nextAction, statusBadge, type StatusKey } from '@/lib/review-status'
import { STATUS_ICONS } from '@/portal/lists/status-icons'

import styles from './review.module.css'

const ALERT_TONE = {
  neutral: 'info',
  info: 'info',
  success: 'success',
  warning: 'warning',
  danger: 'danger',
} as const satisfies Record<ReturnType<typeof statusBadge>[number]['tone'], AlertTone>

/**
 * Where a document stands: its status badges (two on a live item), the line
 * about what happens next for this viewer, and the latest reviewer note. The
 * alert takes the tone of the last badge, the one that says what changed.
 * Arc Alert wraps its content in a `<p>`, so every part here is phrasing
 * content (a `<span>` set to block in the CSS), never a `<div>` or `<p>`.
 * `latestNote` is already trimmed: null means there is no note.
 */
export function ReviewBanner({
  statusKey,
  viewer,
  latestNote,
}: {
  statusKey: StatusKey
  viewer: 'owner' | 'admin'
  latestNote: string | null
}): React.JSX.Element {
  const t = useTranslations('Portal')
  const badges = statusBadge(statusKey)
  const next = nextAction(statusKey, viewer, Boolean(latestNote))
  return (
    <Alert
      tone={ALERT_TONE[badges[badges.length - 1]!.tone]}
      title={t('banner.title')}
      className={styles.banner}
      data-review-banner
      tabIndex={-1}
    >
      <span className={styles.badges}>
        {badges.map((badge) => {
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
      </span>
      {next && (
        <span className={styles.next} data-next-action>
          {t(next.labelKey)}
        </span>
      )}
      {latestNote && (
        <span className={styles.note}>
          <span className={styles.noteLabel}>{t('banner.note')}</span>
          <span className={styles.noteText} dir="auto">
            {latestNote}
          </span>
        </span>
      )}
    </Alert>
  )
}
