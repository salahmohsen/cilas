/**
 * The rules of the thread, all pure. Status, unread, the New line, the rows
 * and the badge are derived from the one ordered list of events.
 */
import type {
  ChangeEvent,
  ChangePart,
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

const OPEN_STATUSES: ReadonlySet<ItemStatus> = new Set(['sent', 'edits', 'discussion', 'removal'])

export const isOpenStatus = (status: ItemStatus) => OPEN_STATUSES.has(status)

type History = Pick<ItemThread, 'events' | 'liveAtStart' | 'liveTierAtStart'>

/** Walks the events once: what the item is now, and whether the site shows it, at which tier. */
const stateOf = ({ events, liveAtStart, liveTierAtStart }: History) => {
  let live = liveAtStart
  let liveTier = liveTierAtStart
  let status: ItemStatus = live ? 'published' : 'sent'
  for (const event of events) {
    if (event.kind === 'change') {
      if (event.source === 'removal-request') status = 'removal'
      // In discussion stays until a status event: a new version does not end the talk.
      else if (event.source === 'owner-send' && status !== 'discussion')
        status = live ? 'edits' : 'sent'
    } else if (event.kind === 'message') {
      if (status === 'sent' || status === 'edits') status = 'discussion'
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

export const statusOf = (thread: History): ItemStatus => stateOf(thread).status

export const liveOf = (thread: History): { live: boolean; tier: PublishTier | null } => {
  const { live, liveTier } = stateOf(thread)
  return { live, tier: liveTier }
}

/** The newest version an owner sent; 0 before the first. */
export const lastVersion = (events: readonly ThreadEvent[]) =>
  events.reduce(
    (max, event) => (event.kind === 'change' ? Math.max(max, event.version ?? 0) : max),
    0,
  )

/** What other people did after the last event the viewer read. */
export const unreadEvents = (
  events: readonly ThreadEvent[],
  lastReadEventId: string | null,
  viewer: Viewer,
): ThreadEvent[] => {
  const read = events.findIndex((event) => event.id === lastReadEventId)
  return events.slice(read + 1).filter((event) => event.actor.id !== viewer.id)
}

/** Where the New line goes: above the first unread event. */
export const newLineEventId = (
  events: readonly ThreadEvent[],
  lastReadEventId: string | null,
  viewer: Viewer,
): string | null => unreadEvents(events, lastReadEventId, viewer)[0]?.id ?? null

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
    canDecide: thread.decision.canDecide,
    at: last.at,
    unread: unreadEvents(thread.events, thread.lastReadEventId, viewer).length,
    last,
  }
}

/** An open thread the viewer may decide waits for them. So do the applicants in their list. */
export const needsDecision = (row: InboxRow): boolean => {
  if (row.nature === 'applicants') return true
  return row.nature === 'thread' && row.canDecide && isOpenStatus(row.status)
}

export const isUnread = (row: InboxRow) => (row.nature === 'thread' ? row.unread > 0 : row.unread)

/** Each item counts once, for unread activity or a decision it needs. Updates never count. */
export const badgeCount = (rows: readonly InboxRow[]) =>
  rows.filter((row) => row.nature !== 'update' && (isUnread(row) || needsDecision(row))).length

export type InboxView = 'all' | 'open' | 'unread' | 'updates'
export type TypeFilter = ItemType | 'applicants'
export const TYPE_FILTERS: readonly TypeFilter[] = [
  'article',
  'course',
  'publication',
  'applicants',
]

export const typeOf = (row: InboxRow): TypeFilter | null =>
  row.nature === 'thread' ? row.type : row.nature === 'applicants' ? 'applicants' : null

export type RowGroups = { open: InboxRow[]; closed: InboxRow[]; updates: InboxRow[] }

const newestFirst = (a: InboxRow, b: InboxRow) => b.at.localeCompare(a.at)

/** The three groups of the list under a view and a type, each newest first. */
export const groupRows = (
  rows: readonly InboxRow[],
  view: InboxView,
  type: TypeFilter | null,
): RowGroups => {
  const shown = rows
    .filter((row) => type === null || typeOf(row) === type)
    .filter((row) => view !== 'unread' || isUnread(row))
    .toSorted(newestFirst)
  const isOpen = (row: InboxRow) =>
    row.nature === 'applicants' || (row.nature === 'thread' && isOpenStatus(row.status))
  const isClosed = (row: InboxRow) => row.nature === 'thread' && !isOpenStatus(row.status)
  return {
    open: view === 'updates' ? [] : shown.filter(isOpen),
    closed: view === 'updates' || view === 'open' ? [] : shown.filter(isClosed),
    updates: view === 'open' ? [] : shown.filter((row) => row.nature === 'update'),
  }
}

export const flatRows = ({ open, closed, updates }: RowGroups) => [...open, ...closed, ...updates]

/** How much room a change part takes; a long change starts closed. */
const PART_WEIGHT: { [Op in ChangePart['op']]: (part: Extract<ChangePart, { op: Op }>) => number } =
  {
    submission: () => 3,
    text: (part) => (part.segments.reduce((sum, { text }) => sum + text.length, 0) > 260 ? 3 : 1),
    title: () => 1,
    details: (part) => part.rows.length,
    cover: () => 2,
    sessions: (part) => Math.ceil(part.items.length / 2),
    people: () => 1,
    order: (part) => Math.ceil(part.items.length / 2),
    removal: () => 1,
  }

const OPEN_WEIGHT = 3

export const startsOpen = ({ parts }: ChangeEvent) =>
  parts.reduce((sum, part) => sum + (PART_WEIGHT[part.op] as (p: ChangePart) => number)(part), 0) <=
  OPEN_WEIGHT

/** The Details timeline holds versions and edits only: no messages, no status events. */
export const changeEvents = (events: readonly ThreadEvent[]): ChangeEvent[] =>
  events.filter((event): event is ChangeEvent => event.kind === 'change')

export type Move = 'approve' | 'decline' | 'remove' | 'keep' | 'withdraw'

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
  { canDecide, canSend }: Pick<DecisionOptions, 'canDecide' | 'canSend'>,
): Move[] => {
  if (!isOpenStatus(status)) return []
  if (canDecide) return status === 'removal' ? ['remove', 'keep'] : ['approve', 'decline']
  return canSend ? ['withdraw'] : []
}
