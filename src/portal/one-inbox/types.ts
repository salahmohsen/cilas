/**
 * The One Inbox contract. The UI reads everything through `InboxSource`; the
 * components take these types as props and never fetch. The plan:
 * `docs/superpowers/plans/2026-12-01-portal-phase-3-one-inbox.md`.
 */
import type { NotificationKind } from '@/lib/notification-kinds'
import type { Tier } from '@/lib/review'
import type { ReviewedCollection } from '@/lib/reviewed-fields'

export type PublishTier = Exclude<Tier, 'owner'>

/** The language of a piece of content, which may differ from the language of the page. */
export type ContentLang = 'en' | 'ar' | 'mixed'

export type Side = 'owner' | 'admin'

export type Actor = { id: string; name: string; side: Side }

type EventBase = { id: string; at: string; actor: Actor }

export type MessageEvent = EventBase & { kind: 'message'; body: string }

export type StatusOutcome = 'published' | 'declined' | 'removed' | 'kept' | 'withdrawn'

export type StatusEvent = EventBase & {
  kind: 'status'
  status: StatusOutcome
  tier?: PublishTier
  /** The title of the cycle a course was approved into. */
  cycle?: string
  note?: string
}

/** One save. It is one event, whatever it changed. */
export type ChangeEvent = EventBase & {
  kind: 'change'
  source: 'owner-send' | 'dashboard-edit' | 'removal-request'
  /** The number of the owner's send. A dashboard edit and a removal request have none. */
  version?: number
  parts: ChangePart[]
}

export type ThreadEvent = MessageEvent | StatusEvent | ChangeEvent

/** A run of text in a changed paragraph. */
export type Segment = { op: 'keep' | 'add' | 'remove'; text: string }

export type CoverRef = { src: string; alt: string }

export type DetailField =
  | 'subtitle'
  | 'credit'
  | 'coverCredit'
  | 'translator'
  | 'licence'
  | 'requestedTier'

export type SessionChange = {
  change: 'kept' | 'added' | 'removed' | 'renamed'
  title: string
  was?: string
}

/** What one save changed: one variant per operation. */
export type ChangePart =
  | {
      op: 'submission'
      excerpt?: string
      lang?: ContentLang
      words?: number
      requestedTier?: PublishTier
    }
  | {
      op: 'text'
      field: 'body' | 'description' | 'intro'
      /** The paragraph's place, from 1. `of` is the number of paragraphs, when known. */
      paragraph: number
      of?: number
      lang: ContentLang
      /** A new paragraph: all of it is added. */
      added?: boolean
      segments: Segment[]
    }
  | { op: 'title'; lang: ContentLang; from: string; to: string }
  /** Values in words, already written for the reader. */
  | { op: 'details'; rows: { field: DetailField; from?: string; to?: string }[] }
  | { op: 'cover'; from: CoverRef | null; to: CoverRef | null }
  /** `allNew`: a first list of sessions, so no entry is marked as a change. */
  | { op: 'sessions'; lang?: ContentLang; allNew?: boolean; items: SessionChange[] }
  | {
      op: 'people'
      role: 'fellows' | 'authors' | 'editors'
      added: string[]
      removed: string[]
      kept: string[]
    }
  /** The new order. `from` is the old place, or null for an article that is new in the list. */
  | { op: 'order'; allNew?: boolean; items: { title: string; from: number | null; to: number }[] }
  | { op: 'removal'; reason: string }

export type ChangeOp = ChangePart['op']

export type ItemType = 'article' | 'course' | 'publication'

/** Derived from the events (`statusOf`), never from who wrote last. */
export type ItemStatus =
  | 'sent'
  | 'edits'
  | 'discussion'
  | 'removal'
  | 'published'
  | 'declined'
  | 'removed'
  | 'withdrawn'

export type ItemOwner = { name: string; role?: 'student' }

/**
 * What the viewer may do with this item. The source decides it for each item,
 * and the UI reads only this: no component asks which role the viewer has.
 */
export type DecisionOptions = {
  /** May publish, decline, remove or keep it. */
  canDecide: boolean
  /** Owns it: may send a new version and withdraw it. */
  canSend: boolean
  /** The tiers the viewer may publish it at. Empty for a publication, which has no tier. */
  tiers: PublishTier[]
  defaultTier: PublishTier | null
  /** Courses only: the cycles an approval can use. */
  cycles: { id: string; title: string }[] | null
}

/** One reviewed item: its facts, its thread and what can be decided on it. */
export type ItemThread = {
  key: string
  type: ItemType
  collection: ReviewedCollection
  title: string
  owners: ItemOwner[]
  /** Whether the site showed it before the first event of the thread. */
  liveAtStart: boolean
  /** The tier it had on the site before the first event of the thread. */
  liveTierAtStart: PublishTier | null
  requestedTier: PublishTier | null
  /** The space it belongs to, by name. `null`: an approval makes one. Left out: none. */
  space?: { name: string } | null
  links: { dashboard: string; read: string | null; live: string | null }
  events: ThreadEvent[]
  /** The last event the viewer has read; null when they read none. */
  lastReadEventId: string | null
  decision: DecisionOptions
  /** What the owner changed and has not sent yet. */
  ownerDraft: ChangePart[]
}

export type Viewer = Actor

export type ThreadRow = {
  nature: 'thread'
  key: string
  type: ItemType
  title: string
  owners: string[]
  /** The space it belongs to, by name, when it has one. */
  space?: { name: string }
  status: ItemStatus
  /** An open item of this kind waits for the viewer's decision. */
  canDecide: boolean
  /** The time of the newest event. */
  at: string
  unread: number
  last: ThreadEvent
}

/** People who wait for a decision on a course. The decision stays on the applicants page. */
export type ApplicantsRow = {
  nature: 'applicants'
  key: string
  courses: { title: string; count: number }[]
  at: string
  unread: boolean
  href: string
}

/** A notification that belongs to no thread. It is read once. */
export type UpdateRow = {
  nature: 'update'
  key: string
  kind: NotificationKind
  text: string
  at: string
  unread: boolean
  href: string
}

export type InboxRow = ThreadRow | ApplicantsRow | UpdateRow

export type InboxFeed = 'threads' | 'applicants' | 'updates'

export type InboxData = {
  viewer: Viewer
  /** The time the data was read. Every age on the page counts from it. */
  now: string
  rows: InboxRow[]
  /** The threads of the thread rows, by row key. */
  threads: Record<string, ItemThread>
  /** Feeds that did not load: the other rows still show. */
  failed: InboxFeed[]
}

export type InboxSource = { load(): Promise<InboxData> }
