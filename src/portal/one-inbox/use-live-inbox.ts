import { useLocale } from 'next-intl'
import { useEffect, useRef, type Dispatch } from 'react'

import type {
  ClientNotificationEvent,
  ClientThreadEvent,
  LiveThreadEvent,
} from '@/lib/realtime/events'
import { subscribeNotifications, tabId } from '@/lib/realtime/stream-client'
import { reviewKey } from '@/lib/reviewed-collections'

import type { InboxAction } from './inbox-state'
import type { InboxData, ItemThread, ThreadEvent, Viewer } from './types'

const BURST_MS = 150

/** The stream's copy of an event as a thread event. A change has its parts only after a read. */
export const liveEvent = (event: LiveThreadEvent, self: boolean, viewer: Viewer): ThreadEvent => {
  const base = {
    id: String(event.id),
    at: event.at,
    actor: { id: self ? viewer.id : 'other-live', name: event.actorName ?? '', side: event.side },
  }
  switch (event.kind) {
    case 'message':
      return {
        ...base,
        kind: 'message',
        body: event.body ?? '',
        ...(event.visibility ? { visibility: event.visibility } : {}),
      }
    case 'change':
      return { ...base, kind: 'change', source: event.source ?? 'owner-send', parts: [] }
    case 'status':
      return {
        ...base,
        kind: 'status',
        status: event.status ?? 'withdrawn',
        ...(event.tier ? { tier: event.tier } : {}),
        ...(event.note ? { note: event.note } : {}),
      }
    case 'reviewer':
      return {
        ...base,
        kind: 'reviewer',
        move: event.reviewerMove ?? 'assigned',
        reviewer: { name: event.reviewerName ?? '' },
        ...(event.version !== undefined ? { version: event.version } : {}),
      }
  }
}

/** The events of a thread after the newest one the tab holds (`threadSince`). */
const readSince = async (
  fetcher: typeof fetch,
  thread: ItemThread,
  locale: string,
): Promise<ThreadEvent[]> => {
  const newest = thread.events.at(-1)
  const query = new URLSearchParams({
    collection: thread.collection,
    id: String(thread.documentId),
    locale,
    ...(newest ? { at: newest.at, after: newest.id } : {}),
  })
  const response = await fetcher(`/api/portal/thread-since?${query}`, { credentials: 'include' })
  if (!response.ok) throw new Error(`thread-since answered ${response.status}`)
  return ((await response.json()) as { events: ThreadEvent[] }).events
}

/**
 * Keeps the open Inbox live on the tab's notifications stream. A notification
 * that another tab or the server made, read or dismissed reads the page again,
 * once for a burst, for its update and applicants rows. A message
 * shows at once. A change or a status shows at once too, and the page data
 * is read again: it holds the change's parts, the copy a decision names and
 * the owner's unsent changes. A text cut on the stream, or an event too big
 * for it, is read from the thread. The tab that caused an event skips it.
 * After a gap (a reconnect, a `resync`, the stream's 15-minute end) and when
 * the tab comes back, the open thread and the list are read again.
 */
export function useLiveInbox({
  view,
  selected,
  dispatch,
  refresh,
  fetcher,
}: {
  view: InboxData
  selected: string | null
  dispatch: Dispatch<InboxAction>
  /** Reads the page data again: the list, its counts and every thread. */
  refresh: () => void
  fetcher: typeof fetch
}) {
  const locale = useLocale()
  const latest = useRef({ view, selected, dispatch, refresh, fetcher, locale })
  useEffect(() => {
    latest.current = { view, selected, dispatch, refresh, fetcher, locale }
  })

  useEffect(() => {
    const catchUp = (key: string) => {
      const { view, dispatch, fetcher, locale } = latest.current
      const thread = view.threads[key]
      if (!thread) return
      readSince(fetcher, thread, locale).then(
        (events) => events.length > 0 && dispatch({ type: 'arrived', key, events }),
        // Refused (the viewer was taken off the thread) or failed: the page is read again.
        () => latest.current.refresh(),
      )
    }
    const onThread = (event: ClientThreadEvent) => {
      if (event.origin && event.origin === tabId()) return
      const { view, dispatch, refresh } = latest.current
      const key = reviewKey(event.collection, event.document)
      // A thread the page does not hold yet: the list is read again.
      if (!view.threads[key]) return refresh()
      const live = event.event
      if (!live) return catchUp(key)
      dispatch({ type: 'arrived', key, events: [liveEvent(live, event.self, view.viewer)] })
      if (live.kind !== 'message') return refresh()
      if (!live.whole) catchUp(key)
    }
    const sync = () => {
      const { selected, refresh } = latest.current
      if (selected) catchUp(selected)
      refresh()
    }
    const back = () => document.visibilityState === 'visible' && sync()
    // "Mark all read" sends one event for each row: the page is read once.
    let soon: ReturnType<typeof setTimeout> | undefined
    const onNotification = (event: ClientNotificationEvent) => {
      if (event.origin === tabId()) return
      clearTimeout(soon)
      soon = setTimeout(() => latest.current.refresh(), BURST_MS)
    }
    const unsubscribe = subscribeNotifications({ event: onNotification, thread: onThread, sync })
    document.addEventListener('visibilitychange', back)
    return () => {
      clearTimeout(soon)
      unsubscribe()
      document.removeEventListener('visibilitychange', back)
    }
  }, [])
}
