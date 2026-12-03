/**
 * The rules of a review thread that the server and the Inbox share, all pure:
 * what an item is (its status) from its events, and which thread event a
 * review move writes. The Inbox UI (`src/portal/one-inbox`) imports them; this
 * folder never imports the portal.
 */
import type { ReviewRequest, ReviewState } from './review'

/** Derived from the events, never from who wrote last. */
export const THREAD_STATUSES = [
  'sent',
  'edits',
  'discussion',
  'removal',
  'published',
  'declined',
  'removed',
  'withdrawn',
] as const
export type ThreadStatus = (typeof THREAD_STATUSES)[number]

/** A thread is open while it waits for a decision or a reply. */
const OPEN_STATUSES: ReadonlySet<ThreadStatus> = new Set(['sent', 'edits', 'discussion', 'removal'])

export const isOpenStatus = (status: ThreadStatus | null | undefined): boolean =>
  status != null && OPEN_STATUSES.has(status)

export const STATUS_OUTCOMES = ['published', 'declined', 'removed', 'kept', 'withdrawn'] as const
export type StatusOutcome = (typeof STATUS_OUTCOMES)[number]

export const CHANGE_SOURCES = ['owner-send', 'dashboard-edit', 'removal-request'] as const
export type ChangeSource = (typeof CHANGE_SOURCES)[number]

export const THREAD_KINDS = ['message', 'change', 'status', 'reviewer'] as const
export type ThreadKind = (typeof THREAD_KINDS)[number]

/** An assigned reviewer reads the draft and the thread, writes and gives an initial approval. */
export const THREAD_SIDES = ['owner', 'admin', 'reviewer'] as const
export type ThreadSide = (typeof THREAD_SIDES)[number]

/**
 * Who reads an event. `internal`: a note between the admins and the assigned
 * reviewers, never shown to an owner. Only a message is ever internal.
 */
export const THREAD_VISIBILITIES = ['public', 'internal'] as const
export type ThreadVisibility = (typeof THREAD_VISIBILITIES)[number]

/** What a `reviewer` event says. None of them changes the status: only an admin decides. */
export const REVIEWER_MOVES = ['assigned', 'unassigned', 'initial-approved'] as const
export type ReviewerMove = (typeof REVIEWER_MOVES)[number]

export type PublishedTier = 'community' | 'public'

/** The facts of an event that decide the status. */
export type StateEvent =
  | { kind: 'message'; visibility?: ThreadVisibility | null }
  | { kind: 'change'; source: ChangeSource }
  | { kind: 'status'; status: StatusOutcome; tier?: PublishedTier | null }
  | { kind: 'reviewer' }

export type ThreadHistory<Event extends StateEvent = StateEvent> = {
  events: readonly Event[]
  /** Whether the site showed the item before the first event of the thread. */
  liveAtStart: boolean
  /** The tier it had on the site before the first event of the thread. */
  liveTierAtStart: PublishedTier | null
}

/** Walks the events once: what the item is now, and whether the site shows it, at which tier. */
export const threadState = ({ events, liveAtStart, liveTierAtStart }: ThreadHistory) => {
  let live = liveAtStart
  let liveTier = liveTierAtStart
  let status: ThreadStatus = live ? 'published' : 'sent'
  for (const event of events) {
    if (event.kind === 'change') {
      if (event.source === 'removal-request') status = 'removal'
      // In discussion stays until a status event: a new version does not end the talk.
      else if (event.source === 'owner-send' && status !== 'discussion')
        status = live ? 'edits' : 'sent'
    } else if (event.kind === 'message') {
      // An internal note is no talk with the owner: the owner's status must not show it.
      // A stored null hides the note from owners too; only an event with no field (a fixture) is public.
      if (event.visibility !== undefined && event.visibility !== 'public') continue
      if (status === 'sent' || status === 'edits') status = 'discussion'
    } else if (event.kind === 'reviewer') {
      continue
    } else if (event.status === 'published') {
      live = true
      liveTier = event.tier ?? liveTier
      status = 'published'
    } else if (event.status === 'kept') {
      status = 'published'
    } else {
      if (event.status === 'removed') {
        live = false
        liveTier = null
      }
      status = event.status
    }
  }
  return { status, live, liveTier }
}

/**
 * The number of the owner's newest send, 0 before the first: the version an
 * initial approval names, and the `vN` the thread shows.
 */
export const sendCount = (events: readonly { kind: string; source?: string | null }[]): number =>
  events.filter(
    (event) => event.kind === 'change' && (event.source ?? 'owner-send') === 'owner-send',
  ).length

/** The status a thread caches in `thread_status`. */
export const threadStatusOf = (history: ThreadHistory): ThreadStatus => threadState(history).status

/**
 * Whether the site showed an item before its first review move: the first move
 * leaves `approved`. (Moves from any other state came after a move that is
 * itself in the history.)
 */
export const startedLive = (firstFrom: ReviewState | null | undefined): boolean =>
  firstFrom === 'approved'

/** One review move, as `review-events` stores it. */
export type Move = {
  from: ReviewState
  to: ReviewState
  request: ReviewRequest | null
  note: string | null
  /** An admin, or a trusted server write: a write with no account counts as an admin. */
  byAdmin: boolean
  /** The tier an approval gives, when the item has one. */
  tier: PublishedTier | null
}

/** What a move writes to the thread: its side comes from the move, not from the actor's role. */
export type ThreadWrite =
  | { side: ThreadSide; kind: 'message'; body: string | null }
  | { side: ThreadSide; kind: 'change'; source: ChangeSource }
  | {
      side: ThreadSide
      kind: 'status'
      status: StatusOutcome
      tier: PublishedTier | null
      note: string | null
    }

/**
 * The thread event of a review move: a submit is an owner change (the hook adds
 * its parts), "changes requested" is the admin's message, any other decision is a
 * status event. Every move to a state is mapped. Only a move to `draft` from
 * `submitted` with a removal request needs the actor: an admin's is the
 * removal, an owner's is the withdrawal of the request.
 */
export const threadWriteOf = ({ from, to, request, note, byAdmin, tier }: Move): ThreadWrite => {
  const text = note?.trim() || null
  switch (to) {
    case 'submitted':
      return {
        side: 'owner',
        kind: 'change',
        source: request === 'removal' ? 'removal-request' : 'owner-send',
      }
    case 'approved':
      return { side: 'admin', kind: 'status', status: 'published', tier, note: text }
    case 'changes_requested':
      return { side: 'admin', kind: 'message', body: text }
    case 'rejected':
      return {
        side: 'admin',
        kind: 'status',
        status: request === 'removal' ? 'kept' : 'declined',
        tier: null,
        note: text,
      }
    case 'draft': {
      const removed =
        from === 'approved' || (from === 'submitted' && request === 'removal' && byAdmin)
      return removed
        ? { side: 'admin', kind: 'status', status: 'removed', tier: null, note: text }
        : { side: 'owner', kind: 'status', status: 'withdrawn', tier: null, note: null }
    }
  }
}
