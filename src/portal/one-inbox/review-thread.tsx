import { useTranslations } from 'next-intl'
import { Fragment, useEffect, useLayoutEffect, useRef } from 'react'

import { Button } from '@/components/arc/button/button'
import { ScrollArea } from '@/components/arc/scroll-area/scroll-area'

import type { PendingDecision } from './inbox-state'
import { Countdown, UndoRing, usePendingLabel } from './pending-line'
import { startsOpen } from './thread-model'
import { ChangeCard, MessageBubble, StatusLine } from './thread-events'
import type { ItemThread } from './types'
import type { EventText } from './use-event-text'
import styles from './thread.module.css'

/** The room above the New line when a thread opens there. */
const OPEN_OFFSET = 16

/**
 * The conversation of one item, newest at the bottom. It opens at the New line,
 * else at the newest event. Mount it with the item's key: a new item opens anew.
 */
export function ReviewThread({
  thread,
  text,
  newLineId,
  pending,
  announcePending,
  expanded,
  onExpand,
  onUndo,
}: {
  thread: ItemThread
  text: EventText
  newLineId: string | null
  pending: PendingDecision | undefined
  /** This is the live region of the waiting decision: true when no Details column shows it. */
  announcePending: boolean
  expanded: Record<string, boolean>
  onExpand: (eventId: string, open: boolean) => void
  onUndo: () => void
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

  // In this preview every new entry is the viewer's own, so the view follows it.
  const entries = thread.events.length + (pending ? 1 : 0)
  const shown = useRef(entries)
  useEffect(() => {
    const node = viewport.current
    if (node && entries > shown.current) node.scrollTop = node.scrollHeight
    shown.current = entries
  }, [entries])

  const noMessages = !pending && !thread.events.some((event) => event.kind === 'message')

  return (
    <ScrollArea
      className={styles.scroll}
      fade={0}
      viewportRef={viewport}
      viewportTabIndex={-1}
      scrollLabel={t('threadLabel')}
    >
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
        {pending && (
          <li className={styles.pendingEvent}>
            <UndoRing endsAt={pending.endsAt} />
            <span role={announcePending ? 'status' : undefined}>
              {label(pending)}
              <span aria-hidden={announcePending || undefined}>
                {' · '}
                <Countdown endsAt={pending.endsAt} />
              </span>
            </span>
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
            <span className={styles.previewNote}>{t('decision.preview')}</span>
          </li>
        )}
      </ol>
      {noMessages && <p className={styles.noMessages}>{t('noMessages')}</p>}
    </ScrollArea>
  )
}
