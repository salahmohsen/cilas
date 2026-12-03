import { useTranslations } from 'next-intl'
import { useEffect, useState, type CSSProperties } from 'react'

import { usePendingStore } from '@/portal/pending/pending-provider'

import type { PendingDecision } from './pending-decisions'
import styles from './thread.module.css'

/** What a waiting decision is about to do, such as "Publishing as Community". */
export function usePendingLabel() {
  const t = useTranslations('Portal.oneInbox')
  return ({ move, tier }: PendingDecision) =>
    move === 'approve' && tier
      ? t('pending.approveAs', { tier: t(`tier.${tier}`) })
      : t(`pending.${move}`)
}

/** "in 5 s", counted down to the end of the undo window, which the provider may pause. */
export function Countdown({ pending }: { pending: PendingDecision }): React.JSX.Element | null {
  const t = useTranslations('Portal.oneInbox.pending')
  const store = usePendingStore()
  const left = () => Math.ceil((store.getView(pending.key)?.remainingMs ?? 0) / 1000)
  const [seconds, setSeconds] = useState(left)
  useEffect(() => {
    const tick = () => setSeconds(left())
    tick()
    const timer = window.setInterval(tick, 250)
    return () => window.clearInterval(timer)
    // `left` reads the store by this key only.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [store, pending.key, pending.state])
  if (pending.state !== 'pending' && pending.state !== 'paused') return null
  return <span className={styles.countdown}>{t('in', { n: seconds })}</span>
}

/** A ring that empties over the undo window. It stays still with reduced motion. */
export function UndoRing({ pending }: { pending: PendingDecision }): React.JSX.Element {
  const store = usePendingStore()
  const [duration] = useState(() => store.getView(pending.key)?.remainingMs ?? 0)
  return (
    <span
      className={styles.ring}
      data-undo-ms={store.undoMs}
      style={
        {
          '--ring-duration': `${duration}ms`,
          animationPlayState: pending.state === 'paused' ? 'paused' : undefined,
        } as CSSProperties
      }
      aria-hidden="true"
    />
  )
}
