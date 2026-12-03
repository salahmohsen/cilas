/**
 * What the reader does in the Inbox, as one pure reducer. The server's data is
 * not copied here: `viewOf` lays these changes over it, so new data (after a
 * write, or a refresh) shows at once and the reader keeps their place.
 */
import { newLineEventId, NO_FILTER, threadRow, type ListFilter } from './thread-model'
import type { InboxData, ItemThread, MessageEvent, PublishTier, ThreadEvent } from './types'

export type DecisionChoice = {
  tier?: PublishTier
  cycle?: string
  cycleMissing?: boolean
  note?: string
}

/** A message on its way: shown at once, and not yet an event of the thread. */
export type SendingMessage = { id: string; body: string; visibility?: 'internal' }

export type InboxState = {
  selected: string | null
  /** With room for one pane: the list, or the selected item. */
  pane: 'list' | 'item'
  filter: ListFilter
  /** Where each opened thread draws its New line. It stays until another item is opened. */
  newLines: Record<string, string | null>
  drafts: Record<string, string>
  /**
   * The threads whose composer writes internal notes. It stays after a note is
   * sent, and goes when the reader opens another item with no words in the box,
   * so words written as a note never come back as a reply.
   */
  notes: Record<string, true>
  /** By `choiceKey`: a new copy of a document is a new form. */
  choices: Record<string, DecisionChoice>
  /** Change events the reader opened or closed. */
  expanded: Record<string, boolean>
  /** The newest event the reader has read of each thread, ahead of the server's data. */
  read: Record<string, string>
  /** Updates and applicants rows the reader read, or marked unread again. */
  rowUnread: Record<string, boolean>
  sending: Record<string, SendingMessage[]>
  /**
   * Events the server saved after the data was read: the reader's own messages,
   * and events that came live or from a catch-up. By thread key.
   */
  added: Record<string, ThreadEvent[]>
  /** The threads whose last message did not save. */
  sendFailed: Record<string, boolean>
  /** The update the reader marked as unread again, for its status line. */
  keptUnread: string | null
  /** The updates the reader dismissed, out of the list before the next load. */
  dismissed: Record<string, true>
}

export type InboxAction =
  | { type: 'select'; key: string; newLine: string | null; read: string | null }
  | { type: 'pane'; pane: InboxState['pane'] }
  | { type: 'filter'; filter: Partial<ListFilter> }
  | { type: 'clearFilter' }
  | { type: 'read'; key: string; eventId: string }
  | { type: 'markUnread'; key: string }
  /** `restore`: the dismissal did not save, so the update is back. */
  | { type: 'dismiss'; key: string }
  | { type: 'restore'; key: string }
  | { type: 'draft'; key: string; text: string }
  | { type: 'noteMode'; key: string; on: boolean }
  | { type: 'sending'; key: string; message: SendingMessage }
  | { type: 'sentMessage'; key: string; id: string; event: MessageEvent }
  | { type: 'sendFailed'; key: string; id: string }
  /** Events of a thread from the stream or a catch-up. */
  | { type: 'arrived'; key: string; events: ThreadEvent[] }
  | { type: 'choose'; key: string; choice: DecisionChoice }
  | { type: 'expand'; eventId: string; open: boolean }

/** The choices of one copy of a document. */
export const choiceKey = (thread: ItemThread) => `${thread.key}@${thread.decision.copy?.updatedAt}`

const without = <T>(record: Record<string, T>, key: string): Record<string, T> => {
  const { [key]: _gone, ...rest } = record
  return rest
}

const addTo = (added: InboxState['added'], key: string, events: ThreadEvent[]) => ({
  ...added,
  [key]: [...(added[key] ?? []), ...events],
})

/** Thread order: time, then id. */
const byOrder = (a: ThreadEvent, b: ThreadEvent) =>
  a.at.localeCompare(b.at) || Number(a.id) - Number(b.id)

/**
 * The thread's events with those added since the load. One copy of each event:
 * the later one (a dashboard edit keeps its id and gets a new time); on a tie
 * the data's, which holds a change's parts, else the one added last (a whole
 * message after its cut live copy). An owner's sends are counted
 * again, as the load counts them.
 */
const mergeEvents = (events: ThreadEvent[], added: readonly ThreadEvent[]): ThreadEvent[] => {
  if (added.length === 0) return events
  const fromData = new Set(events.map(({ id }) => id))
  const byId = new Map(events.map((event) => [event.id, event]))
  for (const event of added) {
    const held = byId.get(event.id)
    const tie = held?.at === event.at
    if (!held || event.at > held.at || (tie && !fromData.has(event.id))) byId.set(event.id, event)
  }
  let sends = 0
  return [...byId.values()]
    .sort(byOrder)
    .map((event) =>
      event.kind === 'change' && event.source === 'owner-send'
        ? { ...event, version: (sends += 1) }
        : event,
    )
}

const sendingWithout = (state: InboxState, key: string, id: string) => ({
  ...state.sending,
  [key]: (state.sending[key] ?? []).filter((message) => message.id !== id),
})

export const inboxReducer = (state: InboxState, action: InboxAction): InboxState => {
  switch (action.type) {
    case 'select': {
      const arriving = state.selected !== action.key || !(action.key in state.newLines)
      const left = state.selected !== action.key ? state.selected : null
      const picked: InboxState = {
        ...state,
        notes: left && !state.drafts[left]?.trim() ? without(state.notes, left) : state.notes,
        selected: action.key,
        keptUnread: null,
        newLines: arriving ? { ...state.newLines, [action.key]: action.newLine } : state.newLines,
      }
      if (action.read === null) return picked
      return {
        ...picked,
        read: { ...picked.read, [action.key]: action.read },
        rowUnread: { ...picked.rowUnread, [action.key]: false },
      }
    }
    case 'pane':
      return { ...state, pane: action.pane }
    case 'filter':
      return { ...state, filter: { ...state.filter, ...action.filter } }
    case 'clearFilter':
      return { ...state, filter: { ...NO_FILTER, sort: state.filter.sort } }
    case 'read':
      return { ...state, read: { ...state.read, [action.key]: action.eventId } }
    case 'markUnread':
      return {
        ...state,
        keptUnread: action.key,
        rowUnread: { ...state.rowUnread, [action.key]: true },
      }
    case 'dismiss':
      return { ...state, dismissed: { ...state.dismissed, [action.key]: true } }
    case 'restore':
      return { ...state, dismissed: without(state.dismissed, action.key) }
    case 'draft':
      return {
        ...state,
        drafts: { ...state.drafts, [action.key]: action.text },
        sendFailed: without(state.sendFailed, action.key),
      }
    case 'noteMode':
      return {
        ...state,
        notes: action.on
          ? { ...state.notes, [action.key]: true }
          : without(state.notes, action.key),
      }
    case 'sending':
      return {
        ...state,
        drafts: without(state.drafts, action.key),
        sendFailed: without(state.sendFailed, action.key),
        sending: {
          ...state.sending,
          [action.key]: [...(state.sending[action.key] ?? []), action.message],
        },
      }
    case 'sentMessage':
      return {
        ...state,
        sending: sendingWithout(state, action.key, action.id),
        added: addTo(state.added, action.key, [action.event]),
        read: { ...state.read, [action.key]: action.event.id },
      }
    case 'arrived':
      return { ...state, added: addTo(state.added, action.key, action.events) }
    case 'sendFailed': {
      const failed = state.sending[action.key]?.find(({ id }) => id === action.id)
      if (!failed) return state
      // The words go back to the box, before anything the reader typed since.
      const typed = state.drafts[action.key]?.trim()
      return {
        ...state,
        sending: sendingWithout(state, action.key, action.id),
        sendFailed: { ...state.sendFailed, [action.key]: true },
        // A note's words go back to a note box.
        notes: failed.visibility ? { ...state.notes, [action.key]: true } : state.notes,
        drafts: {
          ...state.drafts,
          [action.key]: typed ? `${failed.body}\n${state.drafts[action.key]}` : failed.body,
        },
      }
    }
    case 'choose':
      return {
        ...state,
        choices: {
          ...state.choices,
          [action.key]: { ...state.choices[action.key], ...action.choice },
        },
      }
    case 'expand':
      return { ...state, expanded: { ...state.expanded, [action.eventId]: action.open } }
  }
}

export const initialState: InboxState = {
  selected: null,
  pane: 'list',
  filter: NO_FILTER,
  newLines: {},
  drafts: {},
  notes: {},
  choices: {},
  expanded: {},
  read: {},
  rowUnread: {},
  sending: {},
  added: {},
  sendFailed: {},
  keptUnread: null,
  dismissed: {},
}

/** The server's thread with the events and the read mark it does not hold yet. */
const threadView = (thread: ItemThread, state: InboxState): ItemThread => {
  const events = mergeEvents(thread.events, state.added[thread.key] ?? [])
  // The later of the two marks: the data may be older than what the reader has seen here.
  const at = (id: string | null | undefined) => events.findIndex((event) => event.id === id)
  const local = state.read[thread.key]
  const lastReadEventId = at(local) > at(thread.lastReadEventId) ? local! : thread.lastReadEventId
  return { ...thread, events, lastReadEventId }
}

/** The data as the reader sees it now. */
export const viewOf = (data: InboxData, state: InboxState): InboxData => {
  const threads = Object.fromEntries(
    Object.entries(data.threads).map(([key, thread]) => [key, threadView(thread, state)]),
  )
  const rows = data.rows
    .filter((row) => !state.dismissed[row.key])
    .map((row) => {
      if (row.nature === 'thread') {
        const thread = threads[row.key]
        return thread ? threadRow(thread, data.viewer) : row
      }
      return { ...row, unread: state.rowUnread[row.key] ?? row.unread }
    })
  // An event added here is newer than the load, and every age counts from the newest.
  const now = Object.values(state.added)
    .flat()
    .reduce((newest, { at }) => (at > newest ? at : newest), data.now)
  return { ...data, now, rows, threads }
}

/** Picks an item of `view`. Its New line is fixed at the moment the reader comes to it. */
export const selectAction = (view: InboxData, key: string, seen: boolean): InboxAction => {
  const thread = view.threads[key]
  return {
    type: 'select',
    key,
    newLine: thread ? newLineEventId(thread.events, thread.lastReadEventId, view.viewer) : null,
    read: seen ? (thread?.events.at(-1)?.id ?? '') : null,
  }
}
