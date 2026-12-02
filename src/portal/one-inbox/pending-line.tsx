import { useTranslations } from 'next-intl'
import { useEffect, useState, type CSSProperties } from 'react'

import type { PendingDecision } from './inbox-state'
import styles from './thread.module.css'

const secondsLeft = (endsAt: number) => Math.max(0, Math.ceil((endsAt - Date.now()) / 1000))

/** What a waiting decision is about to do, such as "Publishing as Community". */
export function usePendingLabel() {
  const t = useTranslations('Portal.oneInbox')
  return ({ move, tier }: PendingDecision) =>
    move === 'approve' && tier
      ? t('pending.approveAs', { tier: t(`tier.${tier}`) })
      : t(`pending.${move}`)
}

/** "in 5 s", counted down to the end of the undo window. */
export function Countdown({ endsAt }: { endsAt: number }): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox.pending')
  const [left, setLeft] = useState(() => secondsLeft(endsAt))
  useEffect(() => {
    const tick = () => setLeft(secondsLeft(endsAt))
    tick()
    const timer = window.setInterval(tick, 250)
    return () => window.clearInterval(timer)
  }, [endsAt])
  return <span className={styles.countdown}>{t('in', { n: left })}</span>
}

/** A ring that empties over the undo window. It stays still with reduced motion. */
export function UndoRing({ endsAt }: { endsAt: number }): React.JSX.Element {
  const [duration] = useState(() => Math.max(0, endsAt - Date.now()))
  return (
    <span
      className={styles.ring}
      style={{ '--ring-duration': `${duration}ms` } as CSSProperties}
      aria-hidden="true"
    />
  )
}
