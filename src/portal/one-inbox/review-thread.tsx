import { useTranslations } from 'next-intl'
import { Fragment, useEffect, useLayoutEffect, useRef } from 'react'

import { Button } from '@/components/arc/button/button'
import { ScrollArea } from '@/components/arc/scroll-area/scroll-area'

import type { SendingMessage } from './inbox-state'
import type { PendingDecision } from './pending-decisions'
import { Countdown, UndoRing, usePendingLabel } from './pending-line'
import { startsOpen } from './thread-model'
import { ChangeCard, MessageBubble, SendingBubble, StatusLine } from './thread-events'
import type { ItemThread, Viewer } from './types'
import type { EventText } from './use-event-text'
import styles from './thread.module.css'

/** The room above the New line when a thread opens there. */
const OPEN_OFFSET = 16

/** Within this of the end, the reader is at the bottom. */
const AT_BOTTOM = 32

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
    node.scrollTop = line
      ? node.scrollTop +
        line.getBoundingClientRect().top -
        node.getBoundingClientRect().top -
        OPEN_OFFSET
      : node.scrollHeight
  }, [])

  /** Whether the reader was at the end before the entries changed. */
  const atBottom = useRef(true)
  useEffect(() => {
    const node = viewport.current
    if (!node) return
    const read = () => {
      atBottom.current = node.scrollHeight - node.scrollTop - node.clientHeight <= AT_BOTTOM
    }
    read()
    node.addEventListener('scroll', read, { passive: true })
    return () => node.removeEventListener('scroll', read)
  }, [])

  // The view follows a new entry at the bottom, and the viewer's own wherever they are.
  const entries = thread.events.length + sending.length + (pending ? 1 : 0)
  const shown = useRef(entries)
  const last = thread.events.at(-1)
  const own = sending.length > 0 || Boolean(pending) || last?.actor.id === viewer.id
  useEffect(() => {
    const node = viewport.current
    if (node && entries > shown.current && (own || atBottom.current))
      node.scrollTop = node.scrollHeight
    shown.current = entries
  }, [entries, own])

  // Opening a thread reads it. A later event is read only when the view follows it.
  const opened = useRef(false)
  const newest = last?.id
  const watching = Boolean(onSeen)
  useEffect(() => {
    if (!onSeen || !newest) return
    if (!opened.current || own || atBottom.current) onSeen(newest)
    opened.current = true
    // `onSeen` is new on each render: only a new event, or the thread coming on screen, reads.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [newest, watching])

  return (
    <ScrollArea
      className={styles.scroll}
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
              <MessageBubble event={event} text={text} />
            ) : event.kind === 'status' ? (
              <StatusLine event={event} text={text} />
            ) : (
              <ChangeCard
                event={event}
                text={text}
                open={expanded[event.id] ?? startsOpen(event)}
                onToggle={(open) => onExpand(event.id, open)}
                readHref={thread.links.read}
              />
            )}
          </Fragment>
        ))}
        {sending.map((message) => (
          <SendingBubble key={message.id} body={message.body} viewer={viewer} text={text} />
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
  )
}
