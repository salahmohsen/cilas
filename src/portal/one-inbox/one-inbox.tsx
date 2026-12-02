'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'

import { ScrollArea } from '@/components/arc/scroll-area/scroll-area'
import type { TriageListHandle } from '@/components/sdk/triage-list'
import { useRouter } from '@/i18n/navigation'
import { preloadable } from '@/lib/preloadable'
import { undoMsFromEnv } from '@/portal/pending/undo-ms'

import { InboxList } from './inbox-list'
import { useRowTitle, useSearchText } from './inbox-row'
import { ItemHeader, TypeLabel } from './item-header'
import { InboxHeader } from './inbox-header'
import { ListHeader } from './list-header'
import { StatusChip } from './status-chip'
import { ApplicantsPane, UpdatePane } from './plain-panes'
import { ReviewThread } from './review-thread'
import { ThreadComposer } from './thread-composer'
import { ThreadDecision } from './thread-decision'
import { ThreadDetails } from './thread-details'
import { eventElementId } from './thread-events'
import {
  flatRows,
  groupRows,
  isUnread,
  NO_FILTER,
  statusOf,
  TYPE_FILTERS,
  typeOf,
  type RowType,
  type InboxView,
  type Move,
} from './thread-model'
import type { InboxData, ItemThread } from './types'
import { useEventText } from './use-event-text'
import { focusMarked, useFocusAfter } from './use-focus-after'
import { useInbox } from './use-inbox'
import { useDetailsColumn } from './use-details-column'
import { useLayoutMode } from './use-layout-mode'
import styles from './one-inbox.module.css'

const DetailsOverlay = preloadable(() => import('./details-overlay').then((m) => m.DetailsOverlay))
const KeysDialog = preloadable(() => import('./keys-dialog').then((m) => m.KeysDialog))

/** Where a letter is text, or picks an option: no key of the Inbox acts there. */
const TYPING = 'textarea, input:not([type="radio"]), select, [contenteditable], [role="combobox"]'

/** The selector of the decision region of one item. */
const decisionSelector = (key: string) => `[data-inbox-decision="${CSS.escape(key)}"]`

/** An overlay that loads on its first use, and then stays mounted so it can leave. */
const useOverlay = () => {
  const [{ open, used }, set] = useState({ open: false, used: false })
  return {
    open,
    used,
    show: () => set({ open: true, used: true }),
    change: (next: boolean) => set((was) => ({ open: next, used: was.used || next })),
  }
}

/**
 * The one Inbox: the list, the conversation of the open item and its Details.
 * It reads only `data`. What the reader does stays in this component.
 */
export function OneInbox({
  data,
  undoMs = undoMsFromEnv(),
}: {
  data: InboxData
  /** How long a decision waits for Undo. */
  undoMs?: number
}): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox')
  const router = useRouter()
  const { state, dispatch, decide, undo } = useInbox(data, undoMs)
  const { viewer, selected } = state
  const text = useEventText(viewer, state.now)
  const rowTitle = useRowTitle()
  const searchText = useSearchText(text)

  const layout = useRef<HTMLDivElement>(null)
  const { mode, measured } = useLayoutMode(layout)
  const list = useRef<TriageListHandle>(null)
  const statusButton = useRef<HTMLButtonElement>(null)
  const beforeKeys = useRef<HTMLElement | null>(null)
  const focus = useFocusAfter()
  const detailsOverlay = useOverlay()
  const [columnShown, toggleColumn] = useDetailsColumn()
  const columnId = useId()
  const columnVisible = mode === 'docked' && columnShown
  const keys = useOverlay()
  // Details has its column again, so the overlay has nothing to show.
  if (mode === 'docked' && detailsOverlay.open) detailsOverlay.change(false)

  const { filter } = state
  const groups = groupRows(state.rows, filter, searchText)
  const order = flatRows(groups)
  const all = groupRows(state.rows, NO_FILTER, searchText)
  const counts = Object.fromEntries(
    (['all', 'unread', 'needs'] as const).map((view) => [
      view,
      flatRows(groupRows(state.rows, { ...NO_FILTER, view }, searchText)).length,
    ]),
  ) as Record<InboxView, number>
  const typeCounts = Object.fromEntries(
    TYPE_FILTERS.map((type) => [type, state.rows.filter((row) => typeOf(row) === type).length]),
  ) as Record<RowType, number>
  const allDone =
    filter.view === 'all' &&
    filter.type === null &&
    filter.query.trim() === '' &&
    all.open.length === 0 &&
    all.closed.length === 0 &&
    !state.rows.some(isUnread)
  // No row matches: the item that was open stays out of sight, so the page does not claim it is shown.
  const row =
    order.length === 0 ? undefined : state.rows.find((candidate) => candidate.key === selected)
  const thread = row?.nature === 'thread' ? state.threads[row.key] : undefined
  const at = order.findIndex((candidate) => candidate.key === selected)
  const itemShown = mode !== 'single' || state.pane === 'item'

  // The first item is on screen at load in a layout with room for it, so it counts as read. Not before the layout is measured.
  const unseenOnScreen = Boolean(
    measured && row && mode !== 'single' && isUnread(row) && state.keptUnread !== row.key,
  )
  useEffect(() => {
    if (unseenOnScreen && selected) dispatch({ type: 'select', key: selected, seen: true })
  }, [unseenOnScreen, selected, dispatch])

  const open = (key: string) => {
    dispatch({ type: 'open', key })
    focus.afterRender(focusMarked('title'))
  }

  /** The row `step` places away in the list, or the first when the open item is filtered out. */
  const neighbour = (step: 1 | -1) => (at === -1 ? order[0] : order[at + step])

  const goTo = (key: string) => dispatch({ type: 'select', key, seen: itemShown })

  const back = () => {
    dispatch({ type: 'back' })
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

  /** Shows an event of the thread, from the timeline in Details. */
  const jump = (eventId: string) => {
    dispatch({ type: 'expand', eventId, open: true })
    focusInPage(() => {
      const target = document.getElementById(eventElementId(eventId))
      target?.scrollIntoView({ block: 'center' })
      target?.focus({ preventScroll: true })
    })
  }

  /** The Details button and the I key: the column where it has room, else the overlay. */
  const pressDetails = () => (mode === 'docked' ? toggleColumn() : detailsOverlay.show())

  const startDecision = (item: ItemThread, move: Move) => {
    const choice = state.choices[item.key]
    if (move === 'approve' && item.decision.cycles && !choice?.cycle) {
      dispatch({ type: 'choose', key: item.key, choice: { cycleMissing: true } })
      focus.afterRender(() =>
        document
          .querySelector<HTMLElement>(`${decisionSelector(item.key)} [aria-invalid="true"]`)
          ?.focus(),
      )
      return
    }
    const tier =
      move === 'approve' ? (choice?.tier ?? item.decision.defaultTier ?? undefined) : undefined
    const cycle =
      move === 'approve'
        ? item.decision.cycles?.find(({ id }) => id === choice?.cycle)?.title
        : undefined
    // The text in the message box is not part of a decision: it stays where it is.
    decide(item.key, { move, ...(tier ? { tier } : {}), ...(cycle ? { cycle } : {}) }, () => {
      // Focus moves only if it is inside this item's own decision: the reader may be on another item now.
      if (document.activeElement?.closest(decisionSelector(item.key)))
        focus.afterRender(focusMarked('decision'))
    })
    if (columnVisible) return focus.afterRender(focusMarked('undo'))
    // The pending line lands in the thread, which the overlay covers.
    focusInPage(focusMarked('title'))
  }

  const undoDecision = (key: string, from: 'details' | 'thread') => {
    undo(key)
    focus.afterRender(focusMarked(from === 'details' ? 'decide' : 'title'))
  }

  // The keys act only while focus is in the list, the thread or Details (WCAG 2.1.4).
  const onKeys = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement
    // A menu or a dialog renders outside this element; its keys are its own.
    if (!event.currentTarget.contains(target)) return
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
          dispatch({ type: 'open', key: thread.key })
          focus.afterRender(focusMarked('composer'))
        }),
      i:
        thread &&
        (() => {
          dispatch({ type: 'open', key: thread.key })
          pressDetails()
        }),
      u: () => {
        const latest = Object.keys(state.pending).at(-1)
        if (latest) undoDecision(latest, 'thread')
      },
    }
    const action = actions[key]
    if (!action) return
    event.preventDefault()
    // The list also reads letters, to find a row by its title.
    event.stopPropagation()
    action()
  }

  const decisionOf = (item: ItemThread) => (
    <ThreadDecision
      key={item.key}
      thread={item}
      status={statusOf(item)}
      choice={state.choices[item.key] ?? {}}
      pending={state.pending[item.key]}
      onChoose={(choice) => dispatch({ type: 'choose', key: item.key, choice })}
      onDecide={(move) => startDecision(item, move)}
      onSendVersion={() => {
        dispatch({ type: 'sendVersion', key: item.key, at: new Date().toISOString() })
        if (columnVisible) return focus.afterRender(focusMarked('decision'))
        focusInPage(focusMarked('title'))
      }}
      onUndo={() => undoDecision(item.key, 'details')}
    />
  )

  const detailsOf = (item: ItemThread) => (
    <ThreadDetails
      key={item.key}
      thread={item}
      text={text}
      now={state.now}
      decision={decisionOf(item)}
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
          <ItemHeader title={row.text} {...nav}>
            <TypeLabel type="update" />
            <span>{text.ago(row.at)}</span>
          </ItemHeader>
          <UpdatePane
            row={row}
            keptUnread={state.keptUnread === row.key}
            onMarkUnread={() => {
              dispatch({ type: 'markUnread', key: row.key })
              // The button leaves the page, so focus goes to the title.
              focus.afterRender(focusMarked('title'))
            }}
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
          dashboardHref={thread.links.dashboard}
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
        </ItemHeader>
        <ReviewThread
          key={thread.key}
          thread={thread}
          text={text}
          newLineId={state.newLines[thread.key] ?? null}
          pending={state.pending[thread.key]}
          announcePending={!columnVisible}
          expanded={state.expanded}
          onExpand={(eventId, isOpen) => dispatch({ type: 'expand', eventId, open: isOpen })}
          onUndo={() => undoDecision(thread.key, 'thread')}
        />
        <ThreadComposer
          key={`composer:${thread.key}`}
          to={thread.decision.canSend ? t('composer.admins') : (thread.owners[0]?.name ?? '')}
          first={!thread.events.some((event) => event.kind === 'message')}
          value={state.drafts[thread.key] ?? ''}
          onChange={(value) => dispatch({ type: 'draft', key: thread.key, text: value })}
          onSend={() =>
            dispatch({ type: 'sendMessage', key: thread.key, at: new Date().toISOString() })
          }
        />
      </>
    )
  }

  return (
    <div className={styles.surface} data-pane={state.pane} data-portal-bleed>
      <InboxHeader
        type={filter.type}
        counts={typeCounts}
        onType={(type) => dispatch({ type: 'filter', filter: { type } })}
        onKeys={openKeys}
        onKeysIntent={KeysDialog.preload}
        compact={mode === 'single'}
      />
      <div
        ref={layout}
        className={styles.layout}
        data-pane={state.pane}
        data-empty={allDone || undefined}
        data-details={mode === 'docked' && !columnShown ? 'hidden' : undefined}
        onKeyDownCapture={onKeys}
        onFocus={KeysDialog.preload}
      >
        <section className={styles.listColumn} aria-label={t('listLabel')}>
          <ListHeader
            filter={filter}
            counts={counts}
            onFilter={(change) => dispatch({ type: 'filter', filter: change })}
            types={
              mode === 'single'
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
            pending={state.pending}
            selected={selected}
            text={text}
            onSelect={(key) => dispatch({ type: 'select', key, seen: mode !== 'single' })}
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
            id={columnId}
            className={styles.detailsColumn}
            aria-label={t('details.title')}
            hidden={!columnShown}
          >
            <ScrollArea
              className={styles.fill}
              fade={0}
              viewportTabIndex={-1}
              scrollLabel={t('details.title')}
            >
              {detailsOf(thread)}
            </ScrollArea>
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
