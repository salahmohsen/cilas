import {
  Check,
  ChevronDown,
  CircleCheck,
  FileUp,
  PenLine,
  Trash2,
  Undo2,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useId } from 'react'

import { Avatar } from '@/components/arc/avatar/avatar'

import { ChangeParts } from './change-parts'
import type { ChangeEvent, MessageEvent, StatusEvent, StatusOutcome } from './types'
import type { EventText } from './use-event-text'
import styles from './thread.module.css'

/** The element of an event in the thread, which the Details timeline jumps to. */
export const eventElementId = (eventId: string) => `inbox-event-${eventId}`

const itemProps = (eventId: string) => ({ id: eventElementId(eventId), tabIndex: -1 })

function Time({ at, text }: { at: string; text: EventText }) {
  return (
    <time className={styles.time} dateTime={at}>
      {text.ago(at)}
    </time>
  )
}

function AdminTag({ event, text }: { event: Pick<MessageEvent, 'actor'>; text: EventText }) {
  const t = useTranslations('Portal.oneInbox')
  if (event.actor.side !== 'admin' || text.isSelf(event.actor)) return null
  return <span className={styles.adminTag}>{t('adminTag')}</span>
}

/** A message. The viewer's own sit at the end; the others carry an avatar at the start. */
export function MessageBubble({
  event,
  text,
}: {
  event: MessageEvent
  text: EventText
}): React.JSX.Element {
  const mine = text.isSelf(event.actor)
  return (
    <li className={styles.message} data-mine={mine || undefined} {...itemProps(event.id)}>
      {!mine && <Avatar name={event.actor.name} size="sm" aria-hidden="true" />}
      <div className={styles.bubble}>
        <p className={styles.byline}>
          <b>
            <bdi>{text.name(event.actor)}</bdi>
          </b>
          <AdminTag event={event} text={text} />
          <Time at={event.at} text={text} />
        </p>
        <p className={styles.body} dir="auto">
          {event.body}
        </p>
      </div>
    </li>
  )
}

const STATUS_ICONS: Record<StatusOutcome, LucideIcon> = {
  published: CircleCheck,
  declined: X,
  removed: Trash2,
  kept: Check,
  withdrawn: Undo2,
}

/** A decision or a withdrawal: one quiet line in the middle of the thread. */
export function StatusLine({
  event,
  text,
}: {
  event: StatusEvent
  text: EventText
}): React.JSX.Element {
  const Icon = STATUS_ICONS[event.status]
  return (
    <li className={styles.statusEvent} data-outcome={event.status} {...itemProps(event.id)}>
      <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
      <span>{text.sentence(event)}</span>
      <AdminTag event={event} text={text} />
      <Time at={event.at} text={text} />
      {event.note && (
        <p className={styles.statusNote} dir="auto">
          {event.note}
        </p>
      )}
    </li>
  )
}

const changeIcon = ({ source, parts }: ChangeEvent): LucideIcon =>
  source === 'removal-request'
    ? Trash2
    : parts.some((part) => part.op === 'submission')
      ? FileUp
      : PenLine

/** One save: a summary line of its parts, which open in place. */
export function ChangeCard({
  event,
  text,
  open,
  onToggle,
  readHref,
}: {
  event: ChangeEvent
  text: EventText
  open: boolean
  onToggle: (open: boolean) => void
  readHref: string | null
}): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox.change')
  const bodyId = useId()
  const Icon = changeIcon(event)
  const summary = text.summary(event.parts)
  return (
    <li className={styles.change} data-source={event.source} {...itemProps(event.id)}>
      <Icon className={styles.changeIcon} size={16} strokeWidth={1.75} aria-hidden="true" />
      <p className={styles.byline}>
        <span>{text.sentence(event)}</span>
        <AdminTag event={event} text={text} />
        <Time at={event.at} text={text} />
      </p>
      <div className={styles.summaryRow}>
        <p className={styles.summary}>{summary}</p>
        <button
          type="button"
          className={styles.disclosure}
          aria-expanded={open}
          aria-controls={bodyId}
          aria-label={t(open ? 'hideFor' : 'showFor', { summary })}
          onClick={() => onToggle(!open)}
        >
          {t(open ? 'hide' : 'show')}
          <ChevronDown size={14} aria-hidden="true" />
        </button>
      </div>
      <div className={styles.changeBody} id={bodyId} hidden={!open}>
        {open && <ChangeParts parts={event.parts} readHref={readHref} />}
      </div>
    </li>
  )
}
