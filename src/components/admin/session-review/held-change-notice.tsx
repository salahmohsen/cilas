'use client'

import { useRef } from 'react'

import buttonStyles from '@/components/arc/button/button.module.css'
import { ReviewNote } from '@/components/review-note'
import { WithdrawChange } from '@/components/space/withdraw-change'

import styles from './session-review.module.css'

/** What the top of a session's form says, and the one thing its reader can do. */
export type HeldChange =
  | { state: 'finished' }
  | { state: 'waiting' | 'delete'; onWithdraw: () => void }
  | { state: 'admin'; href: string }

export function HeldChangeNotice({
  change,
  text,
}: {
  change: HeldChange
  text: { message: string; openRequest: string }
}) {
  const banner = useRef<HTMLDivElement>(null)
  const waiting = change.state === 'waiting' || change.state === 'delete'
  return (
    <div ref={banner} className={styles.banner} data-held={change.state} tabIndex={-1}>
      <ReviewNote tone={waiting ? 'warning' : 'info'}>{text.message}</ReviewNote>
      {change.state === 'waiting' || change.state === 'delete' ? (
        <WithdrawChange
          onWithdraw={() => {
            change.onWithdraw()
            // The button leaves with the change, so focus stays on the note.
            requestAnimationFrame(() => banner.current?.focus())
          }}
        />
      ) : null}
      {change.state === 'admin' ? (
        <a
          className={`${buttonStyles.button} ${buttonStyles.secondary} ${buttonStyles.sm}`}
          href={change.href}
        >
          {text.openRequest}
        </a>
      ) : null}
    </div>
  )
}
