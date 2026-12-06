/**
 * The One Inbox contract. The UI reads everything through `InboxSource`; the
 * components take these types as props and never fetch. The plan:
 * `docs/superpowers/plans/2026-12-01-portal-phase-3-one-inbox.md`.
 */
import type { NotificationKind } from '@/lib/notification-kinds'
import type { PersonProfile } from '@/lib/space-members'
import type { ReviewRequest, Tier } from '@/lib/review'
import type { ScheduleChange } from '@/lib/schedule-changes'
import type { ReviewedCollection } from '@/lib/reviewed-fields'
import type { ChangePart, ContentLang } from '@/lib/thread-parts'
import type {
  ReviewerMove,
  StatusOutcome,
  ThreadSide,
  ThreadStatus,
  ThreadVisibility,
} from '@/lib/thread-state'

export type PublishTier = Exclude<Tier, 'owner'>

export type Side = ThreadSide

export type Actor = { id: string; name: string; side: Side }

type EventBase = { id: string; at: string; actor: Actor }

export type MessageEvent = EventBase & {
  kind: 'message'
  body: string
  /** `internal`: a note only admins and assigned reviewers read. Left out: public. */
  visibility?: ThreadVisibility
}

export type { StatusOutcome }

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

/** A reviewer was assigned or taken off, or gave an initial approval. It changes no status. */
export type ReviewerEvent = EventBase & {
  kind: 'reviewer'
  move: ReviewerMove
  /** The reviewer the event is about, by name. */
  reviewer: { name: string }
  /** The send an initial approval names. */
  version?: number
}

export type ThreadEvent = MessageEvent | StatusEvent | ChangeEvent | ReviewerEvent

export type ItemType = 'article' | 'course' | 'publication'

/** Derived from the events (`threadState`), never from who wrote last. */
export type ItemStatus = ThreadStatus

export type ItemOwner = {
  name: string
  /** `null`: the person has no account, or no role the Inbox names. */
  role?: ReviewerRole | null
  /** What their card shows. `null`: no person profile. */
  person?: PersonProfile | null
}

/**
 * What the viewer may do with this item. The source decides it for each item,
 * and the UI reads only this: no component asks which role the viewer has.
 */
export type DecisionOptions = {
  /** May publish, decline, remove or keep it. */
  canDecide: boolean
  /** Owns it: writes to the admins. */
  canSend: boolean
  /** May withdraw what waits with the admins. */
  canWithdraw: boolean
  /**
   * The submitted copy that waits, which a decision names and the review endpoint
   * checks. `null`: nothing waits, so there is nothing to decide or withdraw.
   */
  copy: { updatedAt: string; request: ReviewRequest } | null
  /** The tiers the viewer may publish it at. Empty for a publication, which has no tier. */
  tiers: PublishTier[]
  defaultTier: PublishTier | null
  /** Courses only: the cycles an approval can use. */
  cycles: { id: string; title: string }[] | null
  /** Where the Cycle select starts: the cycle of a live course. */
  defaultCycle: string | null
  /** May assign and unassign reviewers. */
  canAssignReviewers: boolean
  /** Is an assigned reviewer: may give an initial approval while the item is open. */
  canInitialApprove: boolean
  /** The viewer's own initial approval: when, and of which send. */
  initialApproval: { at: string; version: number } | null
  /** Reads and writes internal notes: an admin or an assigned reviewer, never an owner as such. */
  canWriteInternalNote: boolean
}

/** The highest CILAS role of an account, as a person row names it. */
export type ReviewerRole = 'admin' | 'fellow' | 'student' | 'member'

/** An assigned reviewer of an item. */
export type ItemReviewer = ItemOwner & {
  /** The account an unassign names: only for a viewer who may unassign. */
  account: number | null
  assignedAt: string
  approvedAt: string | null
  /** The send the reviewer approved. Older than the newest send: the approval is stale. */
  approvedVersion: number | null
}

/** One reviewed item: its facts, its thread and what can be decided on it. */
export type ItemThread = {
  key: string
  /** The id of the document, which every write names. */
  documentId: number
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
  /**
   * Where it is edited (null for a reader who may not edit it, as a reviewer),
   * and its draft preview (null for a publication, which has no page).
   */
  links: { dashboard: string | null; preview: string | null; live: string | null }
  reviewers: ItemReviewer[]
  events: ThreadEvent[]
  /** The last event the viewer has read; null when they read none. */
  lastReadEventId: string | null
  decision: DecisionOptions
  /**
   * What the owner changed and has not sent yet. `null`: the viewer cannot send a version.
   * `unavailable`: the changes could not be read; the owner may still send.
   */
  ownerDraft: ChangePart[] | 'unavailable' | null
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
  /** An open item waits for the viewer: a decision, or a reviewer's initial approval. */
  waitsOnViewer: boolean
  /** The time of the newest event. */
  at: string
  unread: number
  last: ThreadEvent
}

/** People who wait for a decision. The decision stays on the applicants page. */
export type ApplicantsRow = {
  nature: 'applicants'
  key: string
  /** The courses and programmes they wait for. */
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
  /** Who did it, as the notification recorded them. Absent when it names nobody. */
  actor?: { name: string; photo?: string }
  at: string
  unread: boolean
  /** Where it opens, in the viewer's language. `null`: it opens nothing. */
  href: string | null
}

export type SessionRequestState = 'waiting' | 'approved' | 'declined' | 'withdrawn'

/** A text of a session that the request changes, in one language. */
export type SessionTextChange = {
  field: 'title' | 'description' | 'materials'
  lang: ContentLang
  before: string[]
  after: string[]
}

/** What the request does to one session. */
export type SessionRequestEntry = {
  key: string
  /** The session's name as it will be, or as it was when the request deletes it. */
  title: string
  op: 'create' | 'update' | 'delete'
  /** The changes of its meetings (`scheduleChanges`, with every day counted). */
  meetings: ScheduleChange[]
  texts: SessionTextChange[]
  /** The live session is no longer the one the request was made from. */
  conflict?: 'changed' | 'deleted'
}

/** The session changes of one finished course that wait for one decision. */
export type SessionRequest = {
  course: { title: string; dashboard: string }
  fellows: string[]
  state: SessionRequestState
  entries: SessionRequestEntry[]
  /** The decline note. */
  note?: string
  /** Approving moves the last session to this day, which opens the course for edits again. */
  reopensAt?: string
  /** The course's decided requests, newest first. */
  earlier: {
    at: string
    state: Exclude<SessionRequestState, 'waiting'>
    entries: number
    /** Who approved or declined it. A withdrawn request names nobody. */
    by?: string
    note?: string
  }[]
}

/** Session changes that wait for an admin. Only admins get these rows. */
export type SessionsRow = {
  nature: 'sessions'
  key: string
  request: SessionRequest
  at: string
  unread: boolean
}

export type InboxRow = ThreadRow | ApplicantsRow | SessionsRow | UpdateRow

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
