import { UserPlus } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useCallback, useId, useRef, useState } from 'react'

import { Button } from '@/components/arc/button/button'
import { isOpenStatus } from '@/lib/thread-state'

import { ReviewerRows } from './reviewer-rows'
import { statusOf } from './thread-model'
import type { ItemThread } from './types'
import styles from './details.module.css'

/** The heading row of the assigned reviewers: the word, then how many. */
export function ReviewersHeading({ id, count }: { id: string; count: number }): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox.reviewers')
  return (
    <h3 className={`${styles.heading} ${styles.countedHeading}`} id={id}>
      <span>{t('heading')}</span> <span className={styles.count}>{t('count', { count })}</span>
    </h3>
  )
}

/**
 * The assigned reviewers of an item in Details. A viewer who may assign
 * (`canAssignReviewers`) adds and removes them while the thread is open: a
 * closed thread has no reviewers.
 */
export function ReviewerList({
  thread,
  onAssign,
  onAssignIntent,
  onUnassign,
}: {
  thread: ItemThread
  onAssign: () => void
  onAssignIntent: () => void
  onUnassign: (account: number) => Promise<void>
}): React.JSX.Element | null {
  const t = useTranslations('Portal.oneInbox.reviewers')
  const headingId = useId()
  const assignButton = useRef<HTMLButtonElement>(null)
  const focusAssign = useCallback(() => assignButton.current?.focus(), [])
  const [said, setSaid] = useState('')
  const { reviewers, decision } = thread
  const assigns = decision.canAssignReviewers && isOpenStatus(statusOf(thread))
  if (reviewers.length === 0 && !assigns) return null
  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <ReviewersHeading id={headingId} count={reviewers.length} />
      <ReviewerRows
        thread={thread}
        onUnassign={onUnassign}
        onRemoved={(name) => setSaid(t('removed', { name }))}
        onEmptyFocus={focusAssign}
      />
      <p className="sr-only" role="status" aria-live="polite">
        {said}
      </p>
      {assigns && (
        <Button
          ref={assignButton}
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
