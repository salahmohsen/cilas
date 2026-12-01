import { useEffect, useReducer, useRef } from 'react'

import { undoMsFromEnv } from '@/portal/pending/undo-ms'

import { inboxReducer, initialState, type PendingDecision } from './inbox-state'
import type { InboxData } from './types'

/**
 * The Inbox state with its undo windows. A decision waits as long as the portal's
 * undo window, then lands in the thread. This preview keeps it on the page: no
 * request is made, so it does not use the pending provider, which sends one.
 */
export function useInbox(data: InboxData) {
  const [state, dispatch] = useReducer(inboxReducer, data, initialState)
  const timers = useRef(new Map<string, number>())

  useEffect(() => {
    const waiting = timers.current
    return () => waiting.forEach((timer) => window.clearTimeout(timer))
  }, [])

  const stop = (key: string) => {
    window.clearTimeout(timers.current.get(key))
    timers.current.delete(key)
  }

  return {
    state,
    dispatch,
    /** `onLand` runs just before the decision lands, while the page still shows Undo. */
    decide: (key: string, decision: Omit<PendingDecision, 'endsAt'>, onLand: () => void) => {
      const wait = undoMsFromEnv()
      stop(key)
      dispatch({
        type: 'decide',
        key,
        pending: { ...decision, endsAt: Date.now() + wait },
      })
      timers.current.set(
        key,
        window.setTimeout(() => {
          timers.current.delete(key)
          onLand()
          dispatch({ type: 'commit', key, at: new Date().toISOString() })
        }, wait),
      )
    },
    undo: (key: string) => {
      stop(key)
      dispatch({ type: 'undo', key })
    },
  }
}
