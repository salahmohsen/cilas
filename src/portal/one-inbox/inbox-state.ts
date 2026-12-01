/**
 * Everything the reader can change in the Inbox, as one pure reducer. In this
 * preview every change stays here: nothing is sent and nothing is saved.
 */
import {
  flatRows,
  groupRows,
  lastVersion,
  newLineEventId,
  NO_FILTER,
  OUTCOME_OF,
  threadRow,
  type ListFilter,
  type Move,
} from './thread-model'
import type { InboxData, InboxRow, ItemThread, PublishTier, ThreadEvent, Viewer } from './types'

export type PendingDecision = {
  move: Move
  tier?: PublishTier
  /** The title of the chosen cycle, for a course. */
  cycle?: string
  endsAt: number
}

export type DecisionChoice = { tier?: PublishTier; cycle?: string; cycleMissing?: boolean }

export type InboxState = {
  viewer: Viewer
  /** Every age counts from here: the load time, then the time of the newest local event. */
  now: string
  rows: InboxRow[]
  threads: Record<string, ItemThread>
  selected: string | null
  /** With room for one pane: the list, or the selected item. */
  pane: 'list' | 'item'
  filter: ListFilter
  /** Where each opened thread draws its New line. It stays until another item is opened. */
  newLines: Record<string, string | null>
  drafts: Record<string, string>
  choices: Record<string, DecisionChoice>
  /** Change events the reader opened or closed. */
  expanded: Record<string, boolean>
  pending: Record<string, PendingDecision>
  /** The update the reader marked as unread again, for its status line. */
  keptUnread: string | null
}

export type InboxAction =
  /** `seen`: the item is on screen, so its entries are read. */
  | { type: 'select'; key: string; seen: boolean }
  | { type: 'open'; key: string }
  | { type: 'back' }
  | { type: 'filter'; filter: Partial<ListFilter> }
  | { type: 'clearFilter' }
  | { type: 'markUnread'; key: string }
  | { type: 'draft'; key: string; text: string }
  | { type: 'sendMessage'; key: string; at: string }
  | { type: 'sendVersion'; key: string; at: string }
  | { type: 'choose'; key: string; choice: DecisionChoice }
  | { type: 'expand'; eventId: string; open: boolean }
  | { type: 'decide'; key: string; pending: PendingDecision }
  | { type: 'undo'; key: string }
  | { type: 'commit'; key: string; at: string }

const newLineOf = (state: InboxState, key: string) => {
  const thread = state.threads[key]
  return thread ? newLineEventId(thread.events, thread.lastReadEventId, state.viewer) : null
}

const markRead = (state: InboxState, key: string): InboxState => {
  const thread = state.threads[key]
  const read = thread && { ...thread, lastReadEventId: thread.events.at(-1)?.id ?? null }
  return {
    ...state,
    threads: read ? { ...state.threads, [key]: read } : state.threads,
    rows: state.rows.map((row) => {
      if (row.key !== key) return row
      return row.nature === 'thread' ? { ...row, unread: 0 } : { ...row, unread: false }
    }),
  }
}

/** Picks an item. Its New line is fixed at the moment the reader comes to it. */
const select = (state: InboxState, key: string, seen: boolean): InboxState => {
  const arriving = state.selected !== key || !(key in state.newLines)
  const picked: InboxState = {
    ...state,
    selected: key,
    keptUnread: null,
    newLines: arriving ? { ...state.newLines, [key]: newLineOf(state, key) } : state.newLines,
  }
  return seen ? markRead(picked, key) : picked
}

/** Adds one event by the viewer to a thread, and derives its row again. */
const append = (
  state: InboxState,
  key: string,
  event: (id: string) => ThreadEvent,
  patch: Partial<ItemThread> = {},
): InboxState => {
  const thread = state.threads[key]
  if (!thread) return state
  const added = event(`${key}:local-${thread.events.length}`)
  const next: ItemThread = {
    ...thread,
    ...patch,
    events: [...thread.events, added],
    lastReadEventId: added.id,
  }
  return {
    ...state,
    now: added.at > state.now ? added.at : state.now,
    threads: { ...state.threads, [key]: next },
    rows: state.rows.map((row) => (row.key === key ? threadRow(next, state.viewer) : row)),
  }
}

const without = <T>(record: Record<string, T>, key: string): Record<string, T> => {
  const { [key]: _gone, ...rest } = record
  return rest
}

export const inboxReducer = (state: InboxState, action: InboxAction): InboxState => {
  switch (action.type) {
    case 'select':
      return select(state, action.key, action.seen)
    case 'open':
      return { ...select(state, action.key, true), pane: 'item' }
    case 'back':
      return { ...state, pane: 'list' }
    case 'filter':
      return { ...state, filter: { ...state.filter, ...action.filter } }
    case 'clearFilter':
      return { ...state, filter: { ...NO_FILTER, sort: state.filter.sort } }
    case 'markUnread':
      return {
        ...state,
        keptUnread: action.key,
        rows: state.rows.map((row) =>
          row.key === action.key && row.nature === 'update' ? { ...row, unread: true } : row,
        ),
      }
    case 'draft':
      return { ...state, drafts: { ...state.drafts, [action.key]: action.text } }
    case 'sendMessage': {
      const body = state.drafts[action.key]?.trim()
      if (!body) return state
      return append({ ...state, drafts: without(state.drafts, action.key) }, action.key, (id) => ({
        id,
        at: action.at,
        actor: state.viewer,
        kind: 'message',
        body,
      }))
    }
    case 'sendVersion': {
      const thread = state.threads[action.key]
      if (!thread || thread.ownerDraft.length === 0) return state
      return append(
        state,
        action.key,
        (id) => ({
          id,
          at: action.at,
          actor: state.viewer,
          kind: 'change',
          source: 'owner-send',
          version: lastVersion(thread.events) + 1,
          parts: thread.ownerDraft,
        }),
        { ownerDraft: [] },
      )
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
    case 'decide':
      return { ...state, pending: { ...state.pending, [action.key]: action.pending } }
    case 'undo':
      return { ...state, pending: without(state.pending, action.key) }
    case 'commit': {
      const decided = state.pending[action.key]
      if (!decided) return state
      return append(
        { ...state, pending: without(state.pending, action.key) },
        action.key,
        (id) => ({
          id,
          at: action.at,
          actor: state.viewer,
          kind: 'status',
          status: OUTCOME_OF[decided.move],
          ...(decided.tier ? { tier: decided.tier } : {}),
          ...(decided.cycle ? { cycle: decided.cycle } : {}),
        }),
      )
    }
  }
}

/** The first row of the list, which the page shows before the reader picks one. */
export const initialState = (data: InboxData): InboxState => {
  const state: InboxState = {
    viewer: data.viewer,
    now: data.now,
    rows: data.rows,
    threads: data.threads,
    selected: null,
    pane: 'list',
    filter: NO_FILTER,
    newLines: {},
    drafts: {},
    choices: {},
    expanded: {},
    pending: {},
    keptUnread: null,
  }
  const first = flatRows(groupRows(data.rows, NO_FILTER, () => ''))[0]
  return first ? select(state, first.key, false) : state
}
