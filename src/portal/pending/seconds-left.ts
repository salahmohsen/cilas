import { useEffect, useState } from 'react'

import type { PendingState } from './machine'
import { usePendingStore } from './pending-provider'

/** The whole seconds left in the undo window of `key`, which the provider may pause. */
export function useSecondsLeft(key: string, state: PendingState): number {
  const store = usePendingStore()
  const left = () => Math.ceil((store.getView(key)?.remainingMs ?? 0) / 1000)
  const [seconds, setSeconds] = useState(left)
  useEffect(() => {
    const tick = () => setSeconds(left())
    tick()
    const timer = window.setInterval(tick, 250)
    return () => window.clearInterval(timer)
    // `left` reads the store by this key only.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [store, key, state])
  return seconds
}
