import { useReducer, useRef, useState } from 'react'

import { workChanged } from '@/portal/needs/own-work'

import { flatRows, groupRows, NO_FILTER } from './thread-model'
import { inboxReducer, initialState, selectAction, viewOf } from './inbox-state'
import { deleteUpdate, patchUpdate, postMessage, postRead } from './thread-writes'
import type { InboxData, ItemThread } from './types'

/**
 * What the page shows first: the item the link names, open also where there is
 * one pane only; else the first row of the list.
 */
const firstState = ({ data, item }: { data: InboxData; item: string | null }) => {
  const linked = data.rows.find((row) => row.key === item)
  const first = linked ?? flatRows(groupRows(data.rows, NO_FILTER, () => '', data.now))[0]
  if (!first) return initialState
  const picked = inboxReducer(initialState, selectAction(data, first.key, false))
  return linked ? { ...picked, pane: 'item' as const } : picked
}

/**
 * The Inbox state over the server's data, with the writes the reader makes by
 * reading and writing: messages and read marks. A decision is the pending
 * provider's.
 */
export function useInbox(data: InboxData, fetcher: typeof fetch, item: string | null) {
  const [state, dispatch] = useReducer(inboxReducer, { data, item }, firstState)
  const view = viewOf(data, state)
  /** The newest event of each thread the server has been told about. */
  const marked = useRef(new Map<string, string>())
  const [sends, setSends] = useState(0)

  return {
    state,
    view,
    dispatch,
    select: (key: string, seen: boolean) => {
      dispatch(selectAction(view, key, seen))
      const row = view.rows.find((candidate) => candidate.key === key)
      // An update is read once, by its notification. A failed write leaves it unread on the server.
      if (seen && row?.nature === 'update' && row.unread) {
        patchUpdate(fetcher, key, true).catch(() => {})
      }
    },
    markUnread: (key: string) => {
      dispatch({ type: 'markUnread', key })
      patchUpdate(fetcher, key, false).catch(() => {})
    },
    /** Takes an update out of the list at once. It comes back, and this rejects, if it does not save. */
    dismiss: (key: string) => {
      dispatch({ type: 'dismiss', key })
      return deleteUpdate(fetcher, key).catch((error: unknown) => {
        dispatch({ type: 'restore', key })
        throw error
      })
    },
    /** Sends the message box. It shows at once, and goes back to the box if it does not save. */
    send: (thread: ItemThread) => {
      const body = state.drafts[thread.key]?.trim()
      if (!body) return
      const id = `sending-${sends}`
      // Words written as a note go as a note. A viewer who may no longer write one gets the server's 403.
      const visibility = state.notes[thread.key] ? ('internal' as const) : undefined
      setSends(sends + 1)
      dispatch({ type: 'sending', key: thread.key, message: { id, body, visibility } })
      postMessage(fetcher, thread, body, visibility).then(
        (saved) =>
          dispatch({
            type: 'sentMessage',
            key: thread.key,
            id,
            event: { ...saved, kind: 'message', actor: view.viewer },
          }),
        () => dispatch({ type: 'sendFailed', key: thread.key, id }),
      )
    },
    /** The reader has seen a thread up to `eventId`. One write for each newest event. */
    markRead: (thread: ItemThread, eventId: string) => {
      const { key } = thread
      const known = marked.current.get(key) ?? data.threads[key]?.lastReadEventId
      dispatch({ type: 'read', key, eventId })
      if (known === eventId) return
      marked.current.set(key, eventId)
      // A mark that did not save is tried again at the next visit.
      postRead(fetcher, thread, eventId).then(
        // The nav badge counts this thread no more.
        workChanged,
        () => marked.current.delete(key),
      )
    },
  }
}
