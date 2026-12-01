'use client'

import { Keyboard } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useRef, useState, type KeyboardEvent } from 'react'

import { Badge } from '@/components/arc/badge/badge'
import { Button } from '@/components/arc/button/button'
import { ScrollArea } from '@/components/arc/scroll-area/scroll-area'
import type { TriageListHandle } from '@/components/sdk/triage-list'
import { useRouter } from '@/i18n/navigation'
import { preloadable } from '@/lib/preloadable'
import { undoMsFromEnv } from '@/portal/pending/undo-ms'

import { InboxList } from './inbox-list'
import { useRowTitle, useSearchText } from './inbox-row'
import { ItemHeader, TypeLabel } from './item-header'
import { ListHeader } from './list-header'
import { StatusChip } from './status-chip'
import { ApplicantsPane, UpdatePane } from './plain-panes'
import { ReviewThread } from './review-thread'
import { ThreadComposer } from './thread-composer'
import { ThreadDecision } from './thread-decision'
import { ThreadDetails } from './thread-details'
import { eventElementId } from './thread-events'
import {
  badgeCount,
  flatRows,
  groupRows,
  isUnread,
  NO_FILTER,
  statusOf,
  type InboxView,
  type Move,
} from './thread-model'
import type { InboxData, ItemThread } from './types'
import { useEventText } from './use-event-text'
import { focusMarked, useFocusAfter } from './use-focus-after'
import { useInbox } from './use-inbox'
import { useLayoutMode } from './use-layout-mode'
import styles from './one-inbox.module.css'

const DetailsOverlay = preloadable(() => import('./details-overlay').then((m) => m.DetailsOverlay))
const KeysDialog = preloadable(() => import('./keys-dialog').then((m) => m.KeysDialog))

/** Where a letter is text, or picks an option: no key of the Inbox acts there. */
const TYPING = 'textarea, input:not([type="radio"]), select, [contenteditable], [role="combobox"]'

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
  const mode = useLayoutMode(layout)
  const list = useRef<TriageListHandle>(null)
  const statusButton = useRef<HTMLButtonElement>(null)
  const beforeKeys = useRef<HTMLElement | null>(null)
  const focus = useFocusAfter()
  const detailsOverlay = useOverlay()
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
  const unreadItems = state.rows.filter((row) => row.nature !== 'update' && isUnread(row)).length
  const allDone =
    filter.view === 'all' &&
    filter.type === null &&
    filter.query.trim() === '' &&
    all.open.length === 0 &&
    all.closed.length === 0 &&
    !state.rows.some(isUnread)
  const row = state.rows.find((candidate) => candidate.key === selected)
  const thread = row?.nature === 'thread' ? state.threads[row.key] : undefined
  const at = order.findIndex((candidate) => candidate.key === selected)
  const itemShown = mode !== 'single' || state.pane === 'item'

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

  const startDecision = (item: ItemThread, move: Move) => {
    const choice = state.choices[item.key]
    if (move === 'approve' && item.decision.cycles && !choice?.cycle) {
      dispatch({ type: 'choose', key: item.key, choice: { cycleMissing: true } })
      focus.afterRender(() =>
        document.querySelector<HTMLElement>('[data-inbox-decision] [aria-invalid="true"]')?.focus(),
      )
      return
    }
    const tier =
      move === 'approve' ? (choice?.tier ?? item.decision.defaultTier ?? undefined) : undefined
    // The text in the message box is not part of a decision: it stays where it is.
    decide(item.key, { move, ...(tier ? { tier } : {}) }, () => {
      if (document.activeElement?.closest('[data-inbox-decision]'))
        focus.afterRender(focusMarked('decision'))
    })
    if (mode === 'docked') return focus.afterRender(focusMarked('undo'))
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
      if (event.key === 'Escape' && typing.matches('textarea')) {
        event.preventDefault()
        focusMarked('title')()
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
        thread && mode !== 'docked'
          ? () => {
              dispatch({ type: 'open', key: thread.key })
              detailsOverlay.show()
            }
          : undefined,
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
        if (mode === 'docked') return focus.afterRender(focusMarked('decision'))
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
            onMarkUnread={() => dispatch({ type: 'markUnread', key: row.key })}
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
            expanded: detailsOverlay.open,
            onOpen: detailsOverlay.show,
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
          announcePending={mode !== 'docked'}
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

  const countUnavailable = state.rows.length === 0 || data.failed.length > 0

  return (
    <div className={styles.surface} data-pane={state.pane} data-portal-bleed>
      <div className={styles.head}>
        <div className={styles.titleRow}>
          <h1>{t('title')}</h1>
          {!countUnavailable && badgeCount(state.rows) > 0 && (
            <Badge tone="neutral" size="sm" data-inbox-badge>
              <span aria-hidden="true">{badgeCount(state.rows)}</span>
              <span className="sr-only">{t('badge', { n: badgeCount(state.rows) })}</span>
            </Badge>
          )}
          <p className={styles.countLine}>
            {countUnavailable
              ? t('countUnavailable')
              : t('countLine', { open: all.open.length, unread: unreadItems })}
          </p>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className={styles.keysButton}
            aria-keyshortcuts="?"
            onClick={openKeys}
            onPointerEnter={KeysDialog.preload}
            onPointerDown={KeysDialog.preload}
            onFocus={KeysDialog.preload}
          >
            <Keyboard size={16} aria-hidden="true" />
            {t('keys')}
          </Button>
        </div>
        <p className={styles.previewNote}>{t('preview')}</p>
      </div>
      <div
        ref={layout}
        className={styles.layout}
        data-pane={state.pane}
        data-empty={allDone || undefined}
        onKeyDownCapture={onKeys}
        onFocus={KeysDialog.preload}
      >
        <section className={styles.listColumn} aria-label={t('listLabel')}>
          <ListHeader
            filter={filter}
            counts={counts}
            onFilter={(change) => dispatch({ type: 'filter', filter: change })}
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
            {itemShown && item()}
          </section>
        )}
        {!allDone && thread && mode === 'docked' && (
          <aside className={styles.detailsColumn} aria-label={t('details.title')}>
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
