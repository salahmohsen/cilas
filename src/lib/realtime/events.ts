import type { ReviewedCollection } from '@/lib/reviewed-fields'
import type {
  ChangeSource,
  PublishedTier,
  ReviewerMove,
  StatusOutcome,
  ThreadKind,
  ThreadSide,
} from '@/lib/thread-state'

/**
 * The live notification event: what one change to a `notifications` row sends
 * from the database to the recipient's open tabs (docs/realtime-notifications.md).
 * Shared by the server (publish, hub, stream route) and the browser.
 */

export type StoredNotification = {
  id: number
  kind: string
  title: string
  description?: string | null
  link?: string | null
  read_at?: string | null
  actor_name?: string | null
  actor_photo?: string | null
  createdAt: string
}

export type NotificationEvent = {
  op: 'created' | 'updated' | 'deleted'
  id: number
  /** The account whose tabs get the event. The stream drops it before sending. */
  recipient: number
  /** The tab whose request caused the change, so that tab shows no toast. */
  origin?: string
  /** The row after the change. Absent on delete, and when too big for one NOTIFY. */
  doc?: StoredNotification
}

export type ClientNotificationEvent = Omit<NotificationEvent, 'recipient'>

export const NOTIFICATION_CHANNEL = 'cilas_notifications'

export const TAB_HEADER = 'x-cilas-tab'

/**
 * One new or changed event of a review thread, as the stream carries it. A text
 * is cut and a change carries no parts: `whole` is false then, and the tab
 * reads the event itself (src/portal/one-inbox/catch-up.ts).
 */
export type LiveThreadEvent = {
  id: number
  at: string
  kind: ThreadKind
  side: ThreadSide
  /** Only on an internal note, which goes to admins and reviewers only. */
  visibility?: 'internal'
  /** The actor's name, in the site's default language; null for a server write. */
  actorName: string | null
  body?: string
  status?: StatusOutcome
  tier?: PublishedTier
  note?: string
  source?: ChangeSource
  /** A `reviewer` event: what happened, to whom, and the send an initial approval names. */
  reviewerMove?: ReviewerMove
  reviewerName?: string | null
  version?: number
  whole: boolean
}

/**
 * A thread event on its way from the database to the hub: one NOTIFY for all
 * the accounts that may read the thread (src/lib/realtime/thread-publish.ts).
 * The hub sends it to `recipients` only, without `recipients` and `actor`.
 */
export type ThreadWire = {
  stream: 'thread'
  recipients: number[]
  /** The account that caused it, so the hub can tell each tab whether it was its own. */
  actor: number | null
  origin?: string
  collection: ReviewedCollection
  document: number
  /** Absent when too big for one NOTIFY: the tab reads the thread instead. */
  event?: LiveThreadEvent
}

export type ClientThreadEvent = Omit<ThreadWire, 'stream' | 'recipients' | 'actor'> & {
  /** The viewer's own account caused it (in another tab, or by a server write in their name). */
  self: boolean
}
