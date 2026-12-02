import { UserPlus, X } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useId } from 'react'

import { Avatar } from '@/components/arc/avatar/avatar'
import { Badge } from '@/components/arc/badge/badge'
import { Button } from '@/components/arc/button/button'

import { approvesNewest } from './thread-model'
import type { ItemReviewer, ItemThread } from './types'
import styles from './details.module.css'

/** Where a reviewer is: waiting, approved the newest send, or approved an older one. */
const stateOf = (reviewer: ItemReviewer, thread: ItemThread) =>
  reviewer.approvedVersion === null
    ? ({ key: 'waiting', tone: 'neutral' } as const)
    : approvesNewest({ version: reviewer.approvedVersion }, thread.events)
      ? ({ key: 'approved', tone: 'success' } as const)
      : ({ key: 'approvedOlder', tone: 'warning' } as const)

/**
 * The assigned reviewers of an item in Details, each with where their review
 * stands. A viewer who may assign (`canAssignReviewers`) adds and removes them.
 */
export function ReviewerList({
  thread,
  busy,
  failed,
  onAssign,
  onAssignIntent,
  onUnassign,
}: {
  thread: ItemThread
  /** The account whose removal runs now. */
  busy: number | null
  /** The last removal did not go through. */
  failed: boolean
  onAssign: () => void
  onAssignIntent: () => void
  onUnassign: (account: number) => void
}): React.JSX.Element | null {
  const t = useTranslations('Portal.oneInbox.reviewers')
  const headingId = useId()
  const { reviewers, decision } = thread
  if (reviewers.length === 0 && !decision.canAssignReviewers) return null
  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <h3 className={styles.heading} id={headingId}>
        {t('heading')}
      </h3>
      {reviewers.length > 0 ? (
        <ul className={styles.reviewers}>
          {reviewers.map((reviewer) => {
            const { key, tone } = stateOf(reviewer, thread)
            return (
              <li key={`${reviewer.name}:${reviewer.assignedAt}`} className={styles.reviewer}>
                <Avatar name={reviewer.name} size="sm" />
                <span className={styles.reviewerName}>
                  <bdi>{reviewer.name}</bdi>
                </span>
                <Badge tone={tone} size="sm">
                  {t(key, { version: reviewer.approvedVersion ?? 0 })}
                </Badge>
                {decision.canAssignReviewers && reviewer.account !== null && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={t('unassign', { name: reviewer.name })}
                    loading={busy === reviewer.account}
                    onClick={() => reviewer.account !== null && onUnassign(reviewer.account)}
                  >
                    <X size={14} aria-hidden="true" />
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
      ) : (
        <p className={styles.line}>{t('none')}</p>
      )}
      {failed && (
        <p className={`${styles.line} ${styles.error}`} role="alert">
          {t('unassignFailed')}
        </p>
      )}
      {decision.canAssignReviewers && (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          aria-haspopup="dialog"
          onClick={onAssign}
          onPointerEnter={onAssignIntent}
          onPointerDown={onAssignIntent}
          onFocus={onAssignIntent}
        >
          <UserPlus size={14} aria-hidden="true" />
          {t('assign')}
        </Button>
      )}
    </section>
  )
}
