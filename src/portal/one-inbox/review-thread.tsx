import { useTranslations } from 'next-intl'
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'

import { Button } from '@/components/arc/button/button'
import { ScrollArea } from '@/components/arc/scroll-area/scroll-area'

import type { SendingMessage } from './inbox-state'
import type { PendingDecision } from './pending-decisions'
import { Countdown, UndoRing, usePendingLabel } from './pending-line'
import { startsOpen } from './thread-model'
import {
  ChangeCard,
  MessageBubble,
  NoteCard,
  ReviewerLine,
  SendingBubble,
  StatusLine,
} from './thread-events'
import type { ItemThread, Viewer } from './types'
import type { EventText } from './use-event-text'
import styles from './thread.module.css'

/** The room above the New line when a thread opens there. */
const OPEN_OFFSET = 16

/** Within this of the end, the reader is at the bottom. */
const AT_BOTTOM = 32

const isAtBottom = (node: HTMLElement) =>
  node.scrollHeight - node.scrollTop - node.clientHeight <= AT_BOTTOM

/**
 * The conversation of one item, newest at the bottom. It opens at the New line,
 * else at the newest event. Mount it with the item's key: a new item opens anew.
 */
export function ReviewThread({
  thread,
  viewer,
  text,
  newLineId,
  pending,
  sending,
  announcePending,
  expanded,
  onExpand,
  onUndo,
  onSeen,
}: {
  thread: ItemThread
  viewer: Viewer
  text: EventText
  newLineId: string | null
  pending: PendingDecision | undefined
  /** The viewer's messages that are on their way. */
  sending: readonly SendingMessage[]
  /** This is the live region of the waiting decision: true when no Details column shows it. */
  announcePending: boolean
  expanded: Record<string, boolean>
  onExpand: (eventId: string, open: boolean) => void
  onUndo: () => void
  /** The reader has seen the thread up to this event. Absent: the thread is not on screen yet. */
  onSeen: ((eventId: string) => void) | undefined
}): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox')
  const label = usePendingLabel()
  const viewport = useRef<HTMLDivElement>(null)
  const newLine = useRef<HTMLLIElement>(null)

  useLayoutEffect(() => {
    const node = viewport.current
    if (!node) return
    const line = newLine.current
    // A thread opens in place: the stylesheet's smooth scroll is for what comes later.
    node.style.scrollBehavior = 'auto'
    node.scrollTop = line
      ? node.scrollTop +
        line.getBoundingClientRect().top -
        node.getBoundingClientRect().top -
        OPEN_OFFSET
      : node.scrollHeight
    node.style.scrollBehavior = ''
  }, [])

  // The newest event and `onSeen` as they are now, for the scroll listener.
  const last = thread.events.at(-1)
  const newest = last?.id
  const seen = useRef({ newest, onSeen })
  useEffect(() => {
    seen.current = { newest, onSeen }
  })

  /** Whether the reader was at the end before the entries changed. */
  const atBottom = useRef(true)
  /**
   * The view is on its way to the end (the scroll is smooth where the reader
   * allows motion): it counts as at the end until it is there, until it moves
   * up, or until the reader scrolls themselves.
   */
  const jumping = useRef(false)
  /** Entries that came while the reader was scrolled up: the New messages button shows. */
  const [unseen, setUnseen] = useState(false)
  useEffect(() => {
    const node = viewport.current
    if (!node) return
    let top = node.scrollTop
    const read = () => {
      const end = isAtBottom(node)
      // A jump only goes down: a view that moved up is no longer on it.
      const up = node.scrollTop < top
      top = node.scrollTop
      if (jumping.current && !end && !up) return
      jumping.current = false
      atBottom.current = end
      if (!end) return
      // The reader has come down to what arrived: it is read now.
      setUnseen(false)
      const { newest, onSeen } = seen.current
      if (newest && onSeen) onSeen(newest)
    }
    const takeOver = () => {
      jumping.current = false
    }
    const input = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const
    read()
    node.addEventListener('scroll', read, { passive: true })
    for (const name of input) node.addEventListener(name, takeOver, { passive: true })
    return () => {
      node.removeEventListener('scroll', read)
      for (const name of input) node.removeEventListener(name, takeOver)
    }
  }, [])

  /** Down to the end. The motion is the stylesheet's: none for a reader who asks for none. */
  const toEnd = () => {
    const node = viewport.current
    if (!node) return
    setUnseen(false)
    node.scrollTop = node.scrollHeight
    // With no motion the view is there now. Its one scroll event may also carry the reader's
    // next move, so nothing may wait for that event to say the jump is over.
    jumping.current = !isAtBottom(node)
    atBottom.current = true
  }

  // The view follows a new entry at the bottom, and the viewer's own wherever they are.
  // Scrolled up, it stays, and the New messages button shows.
  const entries = thread.events.length + sending.length + (pending ? 1 : 0)
  const shown = useRef(entries)
  const own = sending.length > 0 || Boolean(pending) || last?.actor.id === viewer.id
  useEffect(() => {
    if (entries > shown.current) {
      if (own || atBottom.current || jumping.current) toEnd()
      else setUnseen(true)
    }
    shown.current = entries
    // `toEnd` reads only refs.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [entries, own])

  // Opening a thread reads it. A later event is read only when the view follows it.
  const opened = useRef(false)
  const watching = Boolean(onSeen)
  useEffect(() => {
    if (!onSeen || !newest) return
    if (!opened.current || own || atBottom.current) onSeen(newest)
    opened.current = true
    // `onSeen` is new on each render: only a new event, or the thread coming on screen, reads.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [newest, watching])

  // The New messages button sits over the scroller, not in it: clicking or focusing it never
  // scrolls the thread, which would hide it before the click lands.
  return (
    <div className={styles.scrollFrame}>
      <ScrollArea
        className={styles.scroll}
        viewportClassName={styles.follow}
        fade={0}
        viewportRef={viewport}
        viewportTabIndex={-1}
        scrollLabel={t('threadLabel')}
      >
        {/* Mounted with no text, so a screen reader hears the words that arrive in it. */}
        <p className="sr-only" role="status">
          {announcePending && pending && pending.state !== 'failed' ? label(pending) : ''}
        </p>
        <ol className={styles.thread} aria-label={t('threadLabel')}>
          {thread.events.map((event) => (
            <Fragment key={event.id}>
              {event.id === newLineId && (
                <li className={styles.newLine} ref={newLine}>
                  {t('newDivider')}
                </li>
              )}
              {event.kind === 'message' ? (
                event.visibility === 'internal' ? (
                  <NoteCard event={event} text={text} />
                ) : (
                  <MessageBubble event={event} text={text} />
                )
              ) : event.kind === 'status' ? (
                <StatusLine event={event} text={text} />
              ) : event.kind === 'reviewer' ? (
                <ReviewerLine event={event} text={text} />
              ) : (
                <ChangeCard
                  event={event}
                  text={text}
                  open={expanded[event.id] ?? startsOpen(event)}
                  onToggle={(open) => onExpand(event.id, open)}
                />
              )}
            </Fragment>
          ))}
          {sending.map((message) => (
            <SendingBubble
              key={message.id}
              body={message.body}
              note={message.visibility === 'internal'}
              viewer={viewer}
              text={text}
            />
          ))}
          {pending && pending.state !== 'failed' && (
            <li className={styles.pendingEvent}>
              <UndoRing pending={pending} />
              <span>
                {label(pending)}
                <span aria-hidden="true">
                  {' '}
                  <Countdown pending={pending} />
                </span>
              </span>
              {(pending.state === 'pending' || pending.state === 'paused') && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={t('pending.undoItem', { action: label(pending) })}
                  aria-keyshortcuts="U"
                  onClick={onUndo}
                >
                  {t('pending.undo')}
                </Button>
              )}
            </li>
          )}
        </ol>
      </ScrollArea>
      {unseen && (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className={styles.toNewest}
          onClick={toEnd}
        >
          {t('newMessages')}
        </Button>
      )}
    </div>
  )
}
