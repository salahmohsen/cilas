import { useTranslations } from 'next-intl'

import { nextAction, type StatusKey } from '@/lib/review-status'
import { StatusTags } from '@/portal/lists/status-tags'

import styles from './review.module.css'

/**
 * Where a document stands, as a flat band under the page header: its status
 * tags (two on a live item), the line about what happens next for this
 * viewer, the latest reviewer note, and at the end the moves the page passes
 * in (`actions`). `latestNote` is already trimmed: null means there is no note.
 */
export function ReviewBanner({
  statusKey,
  viewer,
  latestNote,
  actions,
}: {
  statusKey: StatusKey
  viewer: 'owner' | 'admin'
  latestNote: string | null
  actions?: React.ReactNode
}): React.JSX.Element {
  const t = useTranslations('Portal')
  const next = nextAction(statusKey, viewer, Boolean(latestNote))
  return (
    <section
      aria-label={t('banner.title')}
      className={styles.banner}
      data-review-banner
      tabIndex={-1}
    >
      <div className={styles.status}>
        <StatusTags statusKey={statusKey} t={t} />
        {next && (
          <p className={styles.next} data-next-action>
            {t(next.labelKey)}
          </p>
        )}
        {latestNote && (
          <figure className={styles.note}>
            <figcaption className={styles.noteLabel}>{t('banner.note')}</figcaption>
            <p className={styles.noteText} dir="auto">
              {latestNote}
            </p>
          </figure>
        )}
      </div>
      {actions}
    </section>
  )
}
