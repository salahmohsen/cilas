/**
 * The rules of the thread, all pure. Status, unread, the New line, the rows
 * and the badge are derived from the one ordered list of events.
 */
import { addDays, cairoDay } from '@/lib/cairo-day'
import type { ChangePart } from '@/lib/thread-parts'
import { isOpenStatus, sendCount, threadState, threadStatusOf } from '@/lib/thread-state'

import type {
  ChangeEvent,
  DecisionOptions,
  InboxRow,
  ItemStatus,
  ItemThread,
  ItemType,
  PublishTier,
  ThreadEvent,
  ThreadRow,
  Viewer,
} from './types'

type History = Pick<ItemThread, 'events' | 'liveAtStart' | 'liveTierAtStart'>

export const statusOf = (thread: History): ItemStatus => threadStatusOf(thread)

export const liveOf = (thread: History): { live: boolean; tier: PublishTier | null } => {
  const { live, liveTier } = threadState(thread)
  return { live, tier: liveTier }
}

/** What other people did after the last event the viewer read. */
export const unreadEvents = <Event extends { id: string; actor: { id: string } }>(
  events: readonly Event[],
  lastReadEventId: string | null,
  viewer: { id: string },
): Event[] => {
  const read = events.findIndex((event) => event.id === lastReadEventId)
  return events.slice(read + 1).filter((event) => event.actor.id !== viewer.id)
}

/** Where the New line goes: above the first unread event. */
export const newLineEventId = (
  events: readonly ThreadEvent[],
  lastReadEventId: string | null,
  viewer: Viewer,
): string | null => unreadEvents(events, lastReadEventId, viewer)[0]?.id ?? null

/**
 * Whether an initial approval names the owner's newest send. A newer send
 * makes it stale: the reviewer may approve again.
 */
export const approvesNewest = (
  approval: { version: number } | null | undefined,
  events: readonly ThreadEvent[],
): boolean => approval != null && approval.version >= sendCount(events)

/** An item waits for the viewer: a decision, or a reviewer's approval of the newest send. */
const waitsOn = ({ decision, events }: ItemThread): boolean =>
  decision.canDecide ||
  (decision.canInitialApprove && !approvesNewest(decision.initialApproval, events))

export const threadRow = (thread: ItemThread, viewer: Viewer): ThreadRow => {
  const last = thread.events.at(-1)
  if (!last) throw new Error(`The thread ${thread.key} has no event`)
  return {
    nature: 'thread',
    key: thread.key,
    type: thread.type,
    title: thread.title,
    owners: thread.owners.map(({ name }) => name),
    ...(thread.space ? { space: thread.space } : {}),
    status: statusOf(thread),
    waitsOnViewer: waitsOn(thread),
    at: last.at,
    unread: unreadEvents(thread.events, thread.lastReadEventId, viewer).length,
    last,
  }
}

/** An open thread that waits on the viewer needs them. So do the applicants in their list. */
export const needsDecision = (row: InboxRow): boolean => {
  if (row.nature === 'applicants') return true
  if (row.nature === 'sessions') return row.request.state === 'waiting'
  return row.nature === 'thread' && row.waitsOnViewer && isOpenStatus(row.status)
}

export const isUnread = (row: InboxRow) => (row.nature === 'thread' ? row.unread > 0 : row.unread)

/** Each thread counts once, for unread activity or a decision it needs. Updates never count, and applicants count on their own nav item. */
export const badgeCount = (rows: readonly InboxRow[]) =>
  rows.filter((row) => row.nature === 'thread' && (isUnread(row) || needsDecision(row))).length

/** The tabs of the list. */
export type InboxView = 'all' | 'unread' | 'needs'
export type RowType = ItemType | 'applicants' | 'sessions' | 'update'
export const TYPE_FILTERS: readonly RowType[] = [
  'article',
  'course',
  'publication',
  'applicants',
  'sessions',
  'update',
]

/** The types a filter offers: those with an item, and the one that is on. */
export const shownTypes = (counts: Record<RowType, number>, on: RowType | null): RowType[] =>
  TYPE_FILTERS.filter((candidate) => counts[candidate] > 0 || candidate === on)

export const typeOf = (row: InboxRow): RowType => (row.nature === 'thread' ? row.type : row.nature)

export type InboxSort = 'newest' | 'oldest' | 'needs'
export const SORTS: readonly InboxSort[] = ['newest', 'oldest', 'needs']

/** What narrows and orders the list. */
export type ListFilter = { view: InboxView; type: RowType | null; query: string; sort: InboxSort }

export const NO_FILTER: ListFilter = { view: 'all', type: null, query: '', sort: 'newest' }

export type RowGroups = {
  open: InboxRow[]
  /** Closed in the last seven days: the newest event is at most a week before `now`. */
  closed: InboxRow[]
  /** Closed before that, still found by search and filters. */
  older: InboxRow[]
  updates: InboxRow[]
}

/** How long a closed thread stays under "Closed this week". */
export const CLOSED_RECENT_MS = 7 * 24 * 60 * 60 * 1000

const byAge = (a: InboxRow, b: InboxRow) => a.at.localeCompare(b.at)

const ORDERS: Record<InboxSort, (a: InboxRow, b: InboxRow) => number> = {
  newest: (a, b) => byAge(b, a),
  oldest: byAge,
  needs: (a, b) => Number(needsDecision(b)) - Number(needsDecision(a)) || byAge(b, a),
}

/** Every word of the query is in the text, in any case. */
const matches = (text: string, query: string) => {
  const haystack = text.toLocaleLowerCase()
  return query
    .toLocaleLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => haystack.includes(word))
}

/**
 * The groups of the list under a filter, each in the filter's order.
 * `searchText` gives the words of a row that a search can find; `now` splits
 * the closed threads of this week from the older ones.
 */
export const groupRows = (
  rows: readonly InboxRow[],
  { view, type, query, sort }: ListFilter,
  searchText: (row: InboxRow) => string,
  now: string,
): RowGroups => {
  const shown = rows
    .filter((row) => type === null || typeOf(row) === type)
    .filter((row) => query.trim() === '' || matches(searchText(row), query))
    .filter((row) => view !== 'unread' || isUnread(row))
    .filter((row) => view !== 'needs' || needsDecision(row))
    .toSorted(ORDERS[sort])
  const isOpen = (row: InboxRow) =>
    row.nature === 'applicants' ||
    (row.nature === 'sessions' && row.request.state === 'waiting') ||
    (row.nature === 'thread' && isOpenStatus(row.status))
  const isClosed = (row: InboxRow) =>
    (row.nature === 'sessions' && row.request.state !== 'waiting') ||
    (row.nature === 'thread' && !isOpenStatus(row.status))
  const isRecent = (row: InboxRow) => Date.parse(now) - Date.parse(row.at) <= CLOSED_RECENT_MS
  return {
    open: shown.filter(isOpen),
    closed: shown.filter((row) => isClosed(row) && isRecent(row)),
    older: shown.filter((row) => isClosed(row) && !isRecent(row)),
    updates: shown.filter((row) => row.nature === 'update'),
  }
}

export const flatRows = ({ open, closed, older, updates }: RowGroups) => [
  ...open,
  ...closed,
  ...older,
  ...updates,
]

/** How much room a change part takes; a long change starts closed. */
const PART_WEIGHT: { [Op in ChangePart['op']]: (part: Extract<ChangePart, { op: Op }>) => number } =
  {
    submission: () => 3,
    text: (part) => (part.segments.reduce((sum, { text }) => sum + text.length, 0) > 260 ? 3 : 1),
    title: () => 1,
    details: (part) => part.rows.length,
    cover: () => 2,
    sessions: (part) => Math.ceil(part.items.length / 2),
    reading: (part) => Math.ceil(part.items.length / 2),
    people: () => 1,
    order: (part) => Math.ceil(part.items.length / 2),
    removal: () => 1,
  }

const OPEN_WEIGHT = 3

export const startsOpen = ({ parts }: ChangeEvent) =>
  parts.reduce((sum, part) => sum + (PART_WEIGHT[part.op] as (p: ChangePart) => number)(part), 0) <=
  OPEN_WEIGHT

/** The History tab holds versions and edits only: no messages, no status events. */
export const changeEvents = (events: readonly ThreadEvent[]): ChangeEvent[] =>
  events.filter((event): event is ChangeEvent => event.kind === 'change')

export type HistoryDay = 'today' | 'yesterday' | 'earlier'

/** The versions and edits, newest first, by the Cairo day they happened. Empty days are left out. */
export const historyGroups = (
  events: readonly ThreadEvent[],
  now: string,
): { day: HistoryDay; events: ChangeEvent[] }[] => {
  const today = cairoDay(now)!
  const yesterday = addDays(today, -1)
  const dayOf = ({ at }: ChangeEvent): HistoryDay => {
    const day = cairoDay(at)!
    if (day === today) return 'today'
    return day === yesterday ? 'yesterday' : 'earlier'
  }
  const newest = changeEvents(events).toSorted((a, b) => Date.parse(b.at) - Date.parse(a.at))
  return (['today', 'yesterday', 'earlier'] as const)
    .map((day) => ({ day, events: newest.filter((event) => dayOf(event) === day) }))
    .filter((group) => group.events.length > 0)
}

/**
 * The viewer may write in the thread: an admin, an owner, or a reviewer of the
 * open round. A former reviewer reads a closed round and writes nothing.
 */
export const writesThread = ({
  canDecide,
  canSend,
  canWriteInternalNote,
}: Pick<DecisionOptions, 'canDecide' | 'canSend' | 'canWriteInternalNote'>): boolean =>
  canDecide || canSend || canWriteInternalNote

export type Move = 'approve' | 'decline' | 'remove' | 'keep' | 'withdraw'

/** The moves that tell the owner no, so the review rules want a note (`review-moves.ts`). */
export type NoteMove = Extract<Move, 'decline' | 'keep'>

export const isNoteMove = (move: Move): move is NoteMove => move === 'decline' || move === 'keep'

export const OUTCOME_OF = {
  approve: 'published',
  decline: 'declined',
  remove: 'removed',
  keep: 'kept',
  withdraw: 'withdrawn',
} as const satisfies Record<Move, string>

/** The decision buttons of an item for this viewer, the primary one of a decider first. */
export const movesFor = (
  status: ItemStatus,
  { canDecide, canWithdraw, copy }: Pick<DecisionOptions, 'canDecide' | 'canWithdraw' | 'copy'>,
): Move[] => {
  if (!isOpenStatus(status) || !copy) return []
  if (canDecide) return copy.request === 'removal' ? ['remove', 'keep'] : ['approve', 'decline']
  return canWithdraw ? ['withdraw'] : []
}
