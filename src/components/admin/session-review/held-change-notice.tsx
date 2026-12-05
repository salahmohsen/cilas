'use client'

import { Alert } from '@/components/arc/alert/alert'
import { Button } from '@/components/arc/button/button'
import buttonStyles from '@/components/arc/button/button.module.css'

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
  text: { message: string; withdraw: string; openRequest: string }
}) {
  return (
    <div className={styles.banner} data-held={change.state}>
      <Alert
        tone={change.state === 'waiting' || change.state === 'delete' ? 'warning' : 'info'}
        title={text.message}
      />
      {change.state === 'waiting' || change.state === 'delete' ? (
        <Button type="button" variant="secondary" size="sm" onClick={change.onWithdraw}>
          {text.withdraw}
        </Button>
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
