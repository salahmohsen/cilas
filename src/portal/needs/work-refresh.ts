import { isNotificationKind, type NotificationKind } from '@/lib/notification-kinds'
import type { ClientNotificationEvent } from '@/lib/realtime/events'
import { subscribeNotifications, tabId } from '@/lib/realtime/stream-client'

import { subscribeOwnWork } from './own-work'

/**
 * Whether a new notification of this kind means the reader's work changed. A new kind is a type
 * error until it says so here.
 */
export const REFRESHES_WORK: Record<NotificationKind, boolean> = {
  submitted: true,
  withdrawn: true,
  approved: true,
  changes_requested: true,
  rejected: true,
  removed: true,
  application: true,
  mention: false,
  comment: false,
  reply: false,
  reaction: false,
  announcement: false,
  moderation: false,
  report: false,
  event_changed: false,
  joined: false,
  review_assigned: true,
  initially_approved: true,
}

/**
 * Only a created row can change work: a read mark (`updated`) and a dismissal (`deleted`) cannot.
 * A row with no `doc` (too big for one database message) has an unknown kind, so it refreshes.
 */
export const refreshes = (event: ClientNotificationEvent): boolean =>
  event.op === 'created' &&
  (!event.doc || (isNotificationKind(event.doc.kind) && REFRESHES_WORK[event.doc.kind]))

const QUIET_MS = 1_000

/**
 * Coalesces the notification events `wanted` picks, work events and stream reconnects using
 * the existing quiet period. A review thread event is work too: the Inbox badge counts it.
 * This tab's own thread events say nothing new: its writes call `workChanged`.
 */
const subscribeQuietly = (
  refresh: () => void,
  wanted: (event: ClientNotificationEvent) => boolean,
): (() => void) => {
  let timer: ReturnType<typeof setTimeout> | undefined
  const queue = () => {
    clearTimeout(timer)
    timer = setTimeout(refresh, QUIET_MS)
  }
  const unsubscribe = subscribeNotifications({
    event: (event) => {
      if (wanted(event)) queue()
    },
    thread: (event) => {
      if (event.origin !== tabId()) queue()
    },
    sync: queue,
  })
  const unsubscribeOwn = subscribeOwnWork(queue)
  return () => {
    clearTimeout(timer)
    unsubscribeOwn()
    unsubscribe()
  }
}

/** For what shows the reader's work. */
export const subscribeWorkRefresh = (refresh: () => void) => subscribeQuietly(refresh, refreshes)

/**
 * For the nav counts: also the unread dot of the Inbox, which any new, read or dismissed
 * notification can change.
 */
export const subscribeCountsRefresh = (refresh: () => void) => subscribeQuietly(refresh, () => true)
