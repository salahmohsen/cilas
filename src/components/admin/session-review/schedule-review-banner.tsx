'use client'

import { useRef, useState } from 'react'

import { Button } from '@/components/arc/button/button'
import buttonStyles from '@/components/arc/button/button.module.css'
import { ReviewNote } from '@/components/review-note'
import type { ScheduleReview } from '@/lib/calendar-items'
import { preloadable } from '@/lib/preloadable'

import styles from './session-review.module.css'

const ConfirmDialog = preloadable(() =>
  import('@/components/confirm-dialog').then((m) => m.ConfirmDialog),
)

/** The line above a finished course's calendar, and what its viewer can do about it. */
export function ScheduleReviewBanner({
  review,
  text,
  onWithdrawAll,
  returnFocus,
}: {
  review: ScheduleReview
  text: {
    message: string
    openRequest: string
    withdrawAll: string
    question: string
    keep: string
    close: string
  }
  onWithdrawAll?: () => void
  /** Where focus goes after the changes are withdrawn, as the button leaves. */
  returnFocus: () => void
}) {
  const [asking, setAsking] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const withdrew = useRef(false)
  return (
    <div className={styles.banner}>
      <ReviewNote tone={review.state === 'waiting' ? 'warning' : 'info'}>{text.message}</ReviewNote>
      {review.state === 'admin' ? (
        <a
          className={`${buttonStyles.button} ${buttonStyles.secondary} ${buttonStyles.sm}`}
          href={review.href}
        >
          {text.openRequest}
        </a>
      ) : null}
      {review.state === 'waiting' && onWithdrawAll ? (
        <Button
          ref={trigger}
          type="button"
          variant="secondary"
          size="sm"
          onPointerEnter={ConfirmDialog.preload}
          onPointerDown={ConfirmDialog.preload}
          onFocus={ConfirmDialog.preload}
          onClick={() => {
            withdrew.current = false
            setAsking(true)
          }}
        >
          {text.withdrawAll}
        </Button>
      ) : null}
      {asking ? (
        <ConfirmDialog
          title={text.question}
          safe={text.keep}
          danger={text.withdrawAll}
          closeLabel={text.close}
          onSafe={() => setAsking(false)}
          onDanger={() => {
            withdrew.current = true
            setAsking(false)
            onWithdrawAll?.()
          }}
          returnFocus={() => (withdrew.current ? returnFocus() : trigger.current?.focus())}
        />
      ) : null}
    </div>
  )
}
