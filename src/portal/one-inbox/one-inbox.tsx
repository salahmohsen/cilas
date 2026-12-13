'use client'

import { useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { Fragment, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'

import { ScrollArea } from '@/components/arc/scroll-area/scroll-area'
import { useToastStack } from '@/components/arc/toast-stack/toast-stack'
import type { TriageListHandle } from '@/components/sdk/triage-list'
import { useRouter } from '@/i18n/navigation'
import { preloadable } from '@/lib/preloadable'
import { itemKeyOf, itemParamOf } from '@/lib/reviewed-collections'
import { showThread } from '@/lib/realtime/shown-threads'
import type { OwnerMoveResult } from '@/lib/owner-moves'
import type { OwnerMoveInput } from '@/portal/document/owner-actions'
import { announce } from '@/portal/feedback/announce'

import { InboxList } from './inbox-list'
import { useRowTitle, useSearchText } from './inbox-row'
import { ItemHeader, ThreadPeople, TypeLabel } from './item-header'
import { InboxHeader } from './inbox-header'
import { ListHeader } from './list-header'
import { StatusChip } from './status-chip'
import { choiceKey } from './inbox-state'
import { usePendingDecisions, type AdminMove } from './pending-decisions'
import { ApplicantsPane, UpdatePane } from './plain-panes'
import { ReviewThread } from './review-thread'
import { ReviewerList } from './reviewer-list'
import { SessionRequestPane, type SessionDecisions } from './session-request-pane'
import { RequestStateBadge } from './session-request-state'
import { ReadOnlyNote, ThreadComposer } from './thread-composer'
import type { OwnerProblem } from '@/portal/document/owner-problem'

import { ThreadDecision } from './thread-decision'
import { ThreadDetails, type DetailsTab } from './thread-details'
import { eventElementId } from './thread-events'
import {
  flatRows,
  groupRows,
  isNoteMove,
  isUnread,
  movesFor,
  NO_FILTER,
  statusOf,
  TYPE_FILTERS,
  typeOf,
  type RowType,
  type InboxView,
  type NoteMove,
  writesThread,
} from './thread-model'
import type { InboxData, ItemThread } from './types'
import { useEventText } from './use-event-text'
import { focusMarked, useFocusAfter } from './use-focus-after'
import { useInbox } from './use-inbox'
import { useLiveInbox } from './use-live-inbox'
import { useOverlay } from './use-overlay'
import { useDetailsColumn } from './use-details-column'
import { useLayoutMode } from './use-layout-mode'
import { useReviewerMoves } from './use-reviewer-moves'
import { exitPreview } from './thread-writes'
import styles from './one-inbox.module.css'

const DetailsOverlay = preloadable(() => import('./details-overlay').then((m) => m.DetailsOverlay))
const NoteModal = preloadable(() => import('./note-modal').then((m) => m.NoteModal))
const KeysDialog = preloadable(() => import('./keys-dialog').then((m) => m.KeysDialog))
const AssignReviewerModal = preloadable(() =>
  import('./assign-reviewer-modal').then((m) => m.AssignReviewerModal),
)
const PreviewDialog = preloadable(() => import('./preview-dialog').then((m) => m.PreviewDialog))

/** Where a letter is text, or picks an option: no key of the Inbox acts there. */
const TYPING = 'textarea, input, select, [contenteditable], [role="combobox"]'

/** The selector of the decision region of one item. */
const decisionSelector = (key: string) => `[data-inbox-decision="${CSS.escape(key)}"]`

/**
 * Writes the open thread in the address, so a reload keeps it and a link to
 * another item is a change. Next reads the write as its own navigation, without
 * a request to the server.
 */
const writeAddress = (key: string | null) => {
  const url = new URL(window.location.href)
  const value = key === null ? null : itemParamOf(key)
  if (value) url.searchParams.set('item', value)
  else url.searchParams.delete('item')
  window.history.replaceState(null, '', url)
}

/**
 * The one Inbox: the list, the conversation of the open item and its Details.
 * It reads `data`, which a write or a refresh replaces, and keeps the reader's
 * place over it. A decision goes through the pending provider.
 */
export function OneInbox({
  data,
  act,
  fetcher = fetch,
  sessionDecisions,
}: {
  /** Decides a request of session changes. Only a source with such rows passes it. */
  sessionDecisions?: SessionDecisions
  data: InboxData
  /** The `ownerMoveAction` server action, passed by the page. */
  act: (input: OwnerMoveInput) => Promise<OwnerMoveResult>
  /** What sends messages and read marks. */
  fetcher?: typeof fetch
}): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox')
  const router = useRouter()
  /** The thread the address names: a link, a bell row or an email led here. */
  const named = itemKeyOf(useSearchParams()?.get('item'))
  const { state, view, dispatch, select, markUnread, dismiss, send, markRead } = useInbox(
    data,
    fetcher,
    named,
  )
  const { toast } = useToastStack()
  const pending = usePendingDecisions(view.threads)
  const { viewer } = view
  const { selected } = state
  useLiveInbox({ view, selected, dispatch, refresh: () => router.refresh(), fetcher })
  const reviewerMoves = useReviewerMoves(fetcher, () => router.refresh())
  const [owner, setOwner] = useState<{
    busy: { key: string; move: 'send' | 'withdraw' } | null
    problems: Record<string, OwnerProblem>
  }>({ busy: null, problems: {} })
  const text = useEventText(viewer, view.now)
  const rowTitle = useRowTitle()
  const searchText = useSearchText(text)

  const layout = useRef<HTMLDivElement>(null)
  const { mode, measured } = useLayoutMode(layout)
  const list = useRef<TriageListHandle>(null)
  const statusButton = useRef<HTMLButtonElement>(null)
  const column = useRef<HTMLElement>(null)
  const beforeKeys = useRef<HTMLElement | null>(null)
  const focus = useFocusAfter()
  const detailsOverlay = useOverlay()
  const [columnShown, toggleColumn, columnToggled] = useDetailsColumn()
  const columnId = useId()
  /** The tab of Details, the same for every item of this visit. */
  const [detailsTab, setDetailsTab] = useState<DetailsTab>('details')
  const columnVisible = mode === 'docked' && columnShown
  const keys = useOverlay()
  const noteModal = useOverlay()
  const assignModal = useOverlay()
  const preview = useOverlay()
  /** An ended preview turns draft mode off, so it never lingers in the reader's other tabs. */
  const previewEnded = () => {
    preview.change(false)
    void exitPreview(fetcher)
  }
  /** The move a note is asked for, and the copy the reader saw when they asked. */
  const [asked, setAsked] = useState<{ key: string; move: NoteMove; copy: string } | null>(null)
  const beforeNote = useRef<HTMLElement | null>(null)
  const afterNote = useRef<(() => void) | null>(null)
  // Details has its column again, so the overlay has nothing to show.
  if (mode === 'docked' && detailsOverlay.open) detailsOverlay.change(false)

  const { filter } = state
  const groups = groupRows(view.rows, filter, searchText, view.now)
  const order = flatRows(groups)
  const all = groupRows(view.rows, NO_FILTER, searchText, view.now)
  const counts = Object.fromEntries(
    (['all', 'unread', 'needs'] as const).map((name) => [
      name,
      flatRows(groupRows(view.rows, { ...NO_FILTER, view: name }, searchText, view.now)).length,
    ]),
  ) as Record<InboxView, number>
  const typeCounts = Object.fromEntries(
    TYPE_FILTERS.map((type) => [type, view.rows.filter((row) => typeOf(row) === type).length]),
  ) as Record<RowType, number>
  // All done is for a reader who comes to nothing to do. What they open here stays on screen:
  // `rowUnread` holds what they read or marked in this visit.
  const allDone =
    (Object.keys(state.rowUnread).length === 0 || view.rows.length === 0) &&
    filter.view === 'all' &&
    filter.type === null &&
    filter.query.trim() === '' &&
    all.open.length === 0 &&
    all.closed.length + all.older.length === 0 &&
    !view.rows.some(isUnread)
  // No row matches: the item that was open stays out of sight, so the page does not claim it is shown.
  const row =
    order.length === 0 ? undefined : view.rows.find((candidate) => candidate.key === selected)
  const thread = row?.nature === 'thread' ? view.threads[row.key] : undefined
  const at = order.findIndex((candidate) => candidate.key === selected)

  // The assign dialog belongs to one item: another item (a link, history) closes it, so a
  // queue picked for one item never goes to the next.
  const threadKey = thread?.key
  useEffect(() => {
    if (assignModal.open) assignModal.change(false)
    // `assignModal` is new on each render: only another item closes the dialog.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [threadKey])
  const itemShown = mode !== 'single' || state.pane === 'item'

  // The bells show no toast for the thread on screen: the thread shows what happened.
  const shownCollection = itemShown ? thread?.collection : undefined
  const shownDocument = itemShown ? thread?.documentId : undefined
  useEffect(
    () =>
      shownCollection && shownDocument !== undefined
        ? showThread(shownCollection, shownDocument)
        : undefined,
    [shownCollection, shownDocument],
  )

  // The first item is on screen at load in a layout with room for it, so it counts as read. Not before the layout is measured.
  const unseenOnScreen = Boolean(
    measured && row && mode !== 'single' && isUnread(row) && state.keptUnread !== row.key,
  )
  useEffect(() => {
    if (unseenOnScreen && selected) select(selected, true)
    // `select` is new on each render: only a row that comes on screen unread is read.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [unseenOnScreen, selected])

  /**
   * The reader picks an item. Only a shown item goes in the address: a phone
   * list that only moves its highlight must not open the item through the
   * linked-item effect.
   */
  const pick = (key: string, shown: boolean) => {
    select(key, shown)
    if (shown) writeAddress(key)
  }

  /** Shows an item, in the pane of its own where there is room for one only. */
  const show = (key: string) => {
    pick(key, true)
    dispatch({ type: 'pane', pane: 'item' })
  }

  // A link followed while the Inbox is open (a bell row) names another item. The first render
  // already shows the one it was opened with.
  const linked = view.rows.some((candidate) => candidate.key === named) ? named : null
  useEffect(() => {
    if (!linked || (linked === selected && state.pane === 'item')) return
    // WARNING: Next applies each `writeAddress` to the search params in a transition that can land
    // after a newer write (Esc back to the list). Only the address as it stands now opens an item.
    if (itemKeyOf(new URL(window.location.href).searchParams.get('item')) !== linked) return
    select(linked, true)
    dispatch({ type: 'pane', pane: 'item' })
    // Only the address moves this: what the reader picks writes the address itself.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [linked])

  const open = (key: string) => {
    show(key)
    focus.afterRender(focusMarked('title'))
  }

  /** The row `step` places away in the list, or the first when the open item is filtered out. */
  const neighbour = (step: 1 | -1) => (at === -1 ? order[0] : order[at + step])

  const goTo = (key: string) => pick(key, itemShown)

  const back = () => {
    // The list is shown: the same link must open the item again.
    if (mode === 'single') writeAddress(null)
    dispatch({ type: 'pane', pane: 'list' })
    focus.afterRender(() => list.current?.focus(selected))
  }

  const openKeys = () => {
    beforeKeys.current = document.activeElement as HTMLElement | null
    keys.show()
  }

  /** Moves focus to a target in the page, which the Details overlay may cover now. */
  const focusInPage = (target: () => void) => {
    if (!detailsOverlay.open) return focus.afterRender(target)
    detailsOverlay.change(false)
    focus.afterClose(target)
  }

  /** Shows an event of the thread, from the History tab of Details. */
  const jump = (eventId: string) => {
    dispatch({ type: 'expand', eventId, open: true })
    focusInPage(() => {
      const target = document.getElementById(eventElementId(eventId))
      target?.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        block: 'center',
        inline: 'nearest',
      })
      target?.focus({ preventScroll: true })
    })
  }

  /** The Details button and the I key: the column where it has room, else the overlay. */
  const pressDetails = () => {
    if (mode !== 'docked') return detailsOverlay.show()
    // The column goes inert as it closes: focus inside it moves to its button first.
    if (columnShown && column.current?.contains(document.activeElement)) {
      statusButton.current?.focus()
    }
    toggleColumn()
  }

  const startDecision = (item: ItemThread, move: AdminMove) => {
    const key = choiceKey(item)
    const choice = state.choices[key] ?? {}
    const cycle = choice.cycle ?? item.decision.defaultCycle ?? undefined
    if (move === 'approve' && item.decision.cycles && !cycle) {
      dispatch({ type: 'choose', key, choice: { cycleMissing: true } })
      focus.afterRender(() =>
        document
          .querySelector<HTMLElement>(`${decisionSelector(item.key)} [aria-invalid="true"]`)
          ?.focus(),
      )
      return
    }
    if (isNoteMove(move)) {
      beforeNote.current = document.activeElement as HTMLElement | null
      setAsked({ key: item.key, move, copy: choiceKey(item) })
      noteModal.show()
      return
    }
    if (!queueDecision(item, move)) return
    if (columnVisible) return focus.afterRender(focusMarked('undo'))
    // The pending line lands in the thread, which the overlay covers.
    focusInPage(focusMarked('title'))
  }

  const queueDecision = (item: ItemThread, move: AdminMove) => {
    const choice = state.choices[choiceKey(item)] ?? {}
    // The text in the message box is not part of a decision: it stays where it is.
    return pending.decide(item, move, {
      note: choice.note ?? '',
      tier: choice.tier ?? item.decision.defaultTier ?? undefined,
      cycle: choice.cycle ?? item.decision.defaultCycle ?? undefined,
    })
  }

  const askedItem = asked ? view.threads[asked.key] : undefined
  // A newer copy or another admin's decision takes the question away, for good.
  const stillAsked = Boolean(
    asked &&
    askedItem &&
    choiceKey(askedItem) === asked.copy &&
    movesFor(statusOf(askedItem), askedItem.decision).includes(asked.move),
  )

  const confirmNote = () => {
    noteModal.change(false)
    if (!asked || !askedItem || !queueDecision(askedItem, asked.move)) return
    // Never to Undo: Enter or Space is still down from the hold, and its repeat would press it.
    if (!detailsOverlay.open) {
      afterNote.current = focusMarked('title')
      return
    }
    afterNote.current = () => {}
    detailsOverlay.change(false)
    focus.afterClose(focusMarked('title'))
  }

  const noteClosed = (event: Event) => {
    event.preventDefault()
    const run = afterNote.current ?? (() => beforeNote.current?.focus())
    afterNote.current = null
    run()
  }

  /** Focus goes to the next row, else the one before, else the emptied list. */
  const dismissUpdate = (key: string) => {
    const next = neighbour(1) ?? neighbour(-1)
    if (next) pick(next.key, mode !== 'single')
    else writeAddress(null)
    dispatch({ type: 'pane', pane: 'list' })
    dismiss(key).then(
      () => announce(t('update.dismissed')),
      () => toast({ type: 'error', title: t('update.dismissFailed') }),
    )
    focus.afterRender(next ? () => list.current?.focus(next.key) : focusMarked('list'))
  }

  // A phone has no pane for an item that is not shown (the filter now leaves it out): back to the list.
  const stranded = measured && mode === 'single' && state.pane === 'item' && !allDone && !row
  useEffect(() => {
    if (stranded) dispatch({ type: 'pane', pane: 'list' })
  }, [stranded, dispatch])

  // Another tab dismissed the open update: the first row takes its place.
  const gone = selected !== null && !view.rows.some((candidate) => candidate.key === selected)
  useEffect(() => {
    if (!gone) return
    if (order[0]) pick(order[0].key, false)
    if (mode === 'single') dispatch({ type: 'pane', pane: 'list' })
    // Only a row that leaves moves the selection: `order` and `pick` are new on each render.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [gone])

  const undoDecision = (key: string, from: 'details' | 'thread') => {
    pending.undo(key)
    focus.afterRender(focusMarked(from === 'details' ? 'decide' : 'title'))
  }

  /** Send new version, or Withdraw: an owner's move, which has no undo window. */
  const ownerMove = async (item: ItemThread, move: 'send' | 'withdraw') => {
    const { key, collection, documentId } = item
    if (owner.busy || collection === 'publications') return
    setOwner(({ problems: { [key]: _gone, ...problems } }) => ({
      busy: { key, move },
      problems,
    }))
    // A move that fails for no stated reason says the same as one the server refused.
    const result = await act({ collection, id: documentId, move }).catch((): OwnerMoveResult => ({
      ok: false,
      reason: 'refused',
    }))
    setOwner(({ problems }) => ({
      busy: null,
      problems: result.ok ? problems : { ...problems, [key]: result },
    }))
    // The action refreshes the page with its answer, so the new event shows by itself.
    if (!result.ok) return
    if (columnVisible) return focus.afterRender(focusMarked('decision'))
    focusInPage(focusMarked('title'))
  }

  // The keys act only while focus is in the list, the thread or Details (WCAG 2.1.4).
  const onKeys = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement
    // A menu or a dialog renders outside this element; its keys are its own.
    if (!event.currentTarget.contains(target)) return
    // An open person card takes Escape first. Its own listener may run before or after this one.
    const cardOpen = event.defaultPrevented || target.closest('[data-hover-card="open"]') !== null
    if (event.key === 'Escape' && cardOpen) return
    if (event.metaKey || event.ctrlKey || event.altKey) return
    const typing = target.closest(TYPING)
    if (typing) {
      // An input method uses Escape to cancel a word: that is not a way out of the box.
      if (event.key === 'Escape' && typing.matches('textarea') && !event.nativeEvent.isComposing) {
        event.preventDefault()
        back()
      }
      return
    }
    const inList = target.closest('[role="listbox"]') !== null
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key
    const move = (step: 1 | -1) => {
      const next = neighbour(step)
      if (!next) return
      goTo(next.key)
      focus.afterRender(inList ? () => list.current?.focus(next.key) : focusMarked('title'))
    }
    const actions: Record<string, (() => void) | undefined> = {
      j: () => move(1),
      k: () => move(-1),
      Escape: inList ? undefined : back,
      '?': openKeys,
      r:
        thread &&
        (() => {
          show(thread.key)
          focus.afterRender(focusMarked('composer'))
        }),
      i:
        thread &&
        (() => {
          show(thread.key)
          pressDetails()
        }),
      u: () => {
        const latest = Object.values(pending.waiting).findLast(
          ({ state }) => state === 'pending' || state === 'paused',
        )
        if (latest) undoDecision(latest.key, 'thread')
      },
    }
    const action = actions[key]
    if (!action) return
    event.preventDefault()
    // The list also reads letters, to find a row by its title.
    event.stopPropagation()
    action()
  }

  const decisionOf = (item: ItemThread) => {
    const refusal = pending.refusals[item.key]
    return (
      <ThreadDecision
        key={item.key}
        thread={item}
        status={statusOf(item)}
        choice={state.choices[choiceKey(item)] ?? {}}
        pending={pending.waiting[item.key]}
        // A refusal of an older copy is about that copy, except a stale one, which led here.
        refusal={
          refusal?.stale || refusal?.copy === item.decision.copy?.updatedAt ? refusal : undefined
        }
        now={view.now}
        text={text}
        busy={owner.busy?.key === item.key ? owner.busy.move : null}
        problem={owner.problems[item.key]}
        onChoose={(choice) => dispatch({ type: 'choose', key: choiceKey(item), choice })}
        onDecide={(move) => startDecision(item, move)}
        onNoteIntent={NoteModal.preload}
        onWithdraw={() => void ownerMove(item, 'withdraw')}
        onSendVersion={() => void ownerMove(item, 'send')}
        onUndo={() => undoDecision(item.key, 'details')}
        onRetry={() => pending.retry(item.key)}
        approval={{
          state: reviewerMoves.approvalOf(item.key),
          onApprove: () => void reviewerMoves.approve(item),
        }}
      />
    )
  }

  const detailsOf = (item: ItemThread) => (
    <ThreadDetails
      key={item.key}
      thread={item}
      text={text}
      now={view.now}
      decision={decisionOf(item)}
      reviewers={
        <ReviewerList
          thread={item}
          onAssign={assignModal.show}
          onAssignIntent={AssignReviewerModal.preload}
          onUnassign={(account) => reviewerMoves.unassign(item, account)}
        />
      }
      tab={detailsTab}
      onTab={setDetailsTab}
      onJump={jump}
    />
  )

  const stepTo = (step: 1 | -1) => {
    const next = neighbour(step)
    return next ? () => goTo(next.key) : undefined
  }
  const position = at === -1 ? null : { at: at + 1, of: order.length }
  const nav = { position, onBack: back, onPrevious: stepTo(-1), onNext: stepTo(1) }

  const item = () => {
    if (!row) return null
    if (row.nature === 'update') {
      return (
        <>
          <ItemHeader title={rowTitle(row)} {...nav}>
            <TypeLabel type="update" />
            <span>{text.ago(row.at)}</span>
          </ItemHeader>
          <UpdatePane
            row={row}
            title={rowTitle(row)}
            keptUnread={state.keptUnread === row.key}
            onMarkUnread={() => {
              markUnread(row.key)
              // The button leaves the page, so focus goes to the title.
              focus.afterRender(focusMarked('title'))
            }}
            onDismiss={() => dismissUpdate(row.key)}
          />
        </>
      )
    }
    if (row.nature === 'sessions') {
      return (
        <>
          <ItemHeader title={rowTitle(row)} {...nav}>
            <TypeLabel type="sessions" />
            <span>
              {row.request.fellows.map((fellow, index) => (
                <Fragment key={fellow}>
                  {index > 0 ? ' · ' : ''}
                  <bdi>{fellow}</bdi>
                </Fragment>
              ))}
            </span>
            <RequestStateBadge state={row.request.state} />
          </ItemHeader>
          <SessionRequestPane
            key={row.key}
            row={row}
            title={rowTitle(row)}
            text={text}
            decisions={sessionDecisions}
          />
        </>
      )
    }
    if (row.nature === 'applicants') {
      return (
        <>
          <ItemHeader title={rowTitle(row)} {...nav}>
            <TypeLabel type="applicants" />
            <span>{text.ago(row.at)}</span>
          </ItemHeader>
          <ApplicantsPane row={row} title={rowTitle(row)} />
        </>
      )
    }
    if (!thread) return null
    return (
      <>
        <ItemHeader
          title={thread.title}
          open={{
            dashboard: thread.links.dashboard,
            preview: thread.links.preview,
            onPreview: preview.show,
            onPreviewIntent: PreviewDialog.preload,
          }}
          details={{
            status: row.status,
            ref: statusButton,
            expanded: mode === 'docked' ? columnShown : detailsOverlay.open,
            column: mode === 'docked' ? { id: columnId } : null,
            onPress: pressDetails,
            onIntent: DetailsOverlay.preload,
          }}
          {...nav}
        >
          <TypeLabel type={thread.type} />
          <span>
            {thread.owners.map((owner, index) => (
              <bdi key={owner.name}>
                {owner.name}
                {index < thread.owners.length - 1 ? ' · ' : ''}
              </bdi>
            ))}
          </span>
          <StatusChip status={row.status} />
          {thread.space && thread.space.name !== thread.title && <bdi>{thread.space.name}</bdi>}
          <ThreadPeople key={thread.key} thread={thread} />
        </ItemHeader>
        <ReviewThread
          key={thread.key}
          thread={thread}
          viewer={viewer}
          text={text}
          newLineId={state.newLines[thread.key] ?? null}
          pending={pending.waiting[thread.key]}
          sending={state.sending[thread.key] ?? []}
          // Not before the layout is measured: a phone may show the list, not this thread.
          onSeen={measured ? (eventId) => markRead(thread, eventId) : undefined}
          announcePending={!columnVisible}
          expanded={state.expanded}
          onExpand={(eventId, isOpen) => dispatch({ type: 'expand', eventId, open: isOpen })}
          onUndo={() => undoDecision(thread.key, 'thread')}
        />
        {writesThread(thread.decision) ? (
          <ThreadComposer
            key={`composer:${thread.key}`}
            to={thread.decision.canSend ? t('composer.admins') : (thread.owners[0]?.name ?? '')}
            first={!thread.events.some((event) => event.kind === 'message')}
            value={state.drafts[thread.key] ?? ''}
            failed={Boolean(state.sendFailed[thread.key])}
            notes={
              thread.decision.canWriteInternalNote
                ? {
                    on: Boolean(state.notes[thread.key]),
                    onChange: (on) => dispatch({ type: 'noteMode', key: thread.key, on }),
                  }
                : null
            }
            onChange={(value) => dispatch({ type: 'draft', key: thread.key, text: value })}
            onSend={() => send(thread)}
          />
        ) : (
          <ReadOnlyNote />
        )}
      </>
    )
  }

  return (
    <div
      className={styles.surface}
      data-pane={state.pane}
      data-portal-bleed
      // The open item has the screen to itself: the phone bottom bar steps aside (shell-root.css).
      data-portal-bar-hidden={state.pane === 'item' && !allDone && row ? '' : undefined}
    >
      <InboxHeader
        type={filter.type}
        counts={typeCounts}
        open={all.open.length}
        unread={counts.unread}
        onType={(type) => dispatch({ type: 'filter', filter: { type } })}
        onKeys={openKeys}
        onKeysIntent={KeysDialog.preload}
      />
      <div
        ref={layout}
        className={styles.layout}
        data-pane={state.pane}
        data-empty={allDone || undefined}
        onKeyDownCapture={onKeys}
        onFocus={KeysDialog.preload}
      >
        <section
          className={styles.listColumn}
          aria-label={t('listLabel')}
          tabIndex={-1}
          data-inbox-focus="list"
        >
          <ListHeader
            filter={filter}
            counts={counts}
            onFilter={(change) => dispatch({ type: 'filter', filter: change })}
            // Short of the docked room the header's chips may scroll out of view, so the Sort menu lists the types too.
            types={
              mode !== 'docked'
                ? {
                    counts: typeCounts,
                    onType: (type) => dispatch({ type: 'filter', filter: { type } }),
                  }
                : undefined
            }
          />
          <InboxList
            listRef={list}
            groups={groups}
            allDone={allDone}
            failed={data.failed}
            pending={pending.waiting}
            selected={selected}
            text={text}
            onSelect={(key) => pick(key, mode !== 'single')}
            onOpen={open}
            onShowUpdates={
              all.updates.length > 0
                ? () => dispatch({ type: 'filter', filter: { type: 'update' } })
                : undefined
            }
            onClearFilters={() => dispatch({ type: 'clearFilter' })}
            onRetry={() => router.refresh()}
          />
        </section>
        {!allDone && (
          <section
            className={styles.itemColumn}
            aria-label={t('itemLabel')}
            data-plain={thread ? undefined : ''}
          >
            {itemShown &&
              (item() ??
                (order.length === 0 && <p className={styles.noMatch}>{t('empty.noMatchItem')}</p>))}
          </section>
        )}
        {!allDone && thread && mode === 'docked' && (
          <aside
            ref={column}
            id={columnId}
            className={styles.detailsColumn}
            aria-label={t('details.title')}
            aria-hidden={columnShown ? undefined : true}
            inert={!columnShown}
            data-collapsed={columnShown ? undefined : ''}
            data-animate={columnToggled ? '' : undefined}
          >
            <div className={styles.detailsInner}>
              <ScrollArea
                className={styles.fill}
                fade={0}
                viewportTabIndex={-1}
                scrollLabel={t('details.title')}
              >
                {detailsOf(thread)}
              </ScrollArea>
            </div>
          </aside>
        )}
      </div>
      {detailsOverlay.used && thread && (
        <DetailsOverlay
          open={detailsOverlay.open && mode !== 'docked'}
          sheet={mode === 'single'}
          onOpenChange={detailsOverlay.change}
          onCloseAutoFocus={(event) => focus.closed(event, () => statusButton.current?.focus())}
        >
          {detailsOf(thread)}
        </DetailsOverlay>
      )}
      {noteModal.used && asked && askedItem && (
        <NoteModal
          open={noteModal.open && stillAsked}
          move={asked.move}
          title={askedItem.title}
          note={state.choices[choiceKey(askedItem)]?.note ?? ''}
          onNote={(note) =>
            dispatch({ type: 'choose', key: choiceKey(askedItem), choice: { note } })
          }
          onConfirm={confirmNote}
          onOpenChange={noteModal.change}
          onCloseAutoFocus={noteClosed}
        />
      )}
      {assignModal.used && thread && (
        <AssignReviewerModal
          open={assignModal.open}
          key={thread.key}
          thread={thread}
          search={reviewerMoves.search}
          onAssign={(accounts) => reviewerMoves.assign(thread, accounts)}
          onUnassign={(account) => reviewerMoves.unassign(thread, account)}
          onOpenChange={assignModal.change}
        />
      )}
      {preview.used && thread?.links.preview && (
        <PreviewDialog
          open={preview.open}
          title={thread.title}
          src={thread.links.preview}
          onOpenChange={preview.change}
          onEnd={previewEnded}
        />
      )}
      {keys.used && (
        <KeysDialog
          open={keys.open}
          onOpenChange={keys.change}
          onCloseAutoFocus={(event) => focus.closed(event, () => beforeKeys.current?.focus())}
        />
      )}
    </div>
  )
}
