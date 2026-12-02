import { ChevronDown, FileUp, PenLine, Trash2, type LucideIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useId, type ReactNode } from 'react'

import { Avatar } from '@/components/arc/avatar/avatar'

import { Age } from './age'
import { ChangeParts } from './change-parts'
import type { ChangeEvent, MessageEvent, StatusEvent, Viewer } from './types'
import type { EventText } from './use-event-text'
import styles from './thread.module.css'

/** The element of an event in the thread, which the Details timeline jumps to. */
export const eventElementId = (eventId: string) => `inbox-event-${eventId}`

function AdminTag({ event, text }: { event: { actor: MessageEvent['actor'] }; text: EventText }) {
  const t = useTranslations('Portal.oneInbox')
  if (event.actor.side !== 'admin' || text.isSelf(event.actor)) return null
  return <span className={styles.adminTag}>{t('adminTag')}</span>
}

/**
 * One entry of the thread: a round mark at the start, then a line of who and
 * what with the age at its end, and the body under it, in line with the name.
 */
function Entry({
  event,
  kind,
  source,
  lead,
  line,
  children,
  text,
}: {
  event: { id: string; at: string }
  kind: string
  source?: string
  lead: ReactNode
  line: ReactNode
  children?: ReactNode
  text: EventText
}) {
  return (
    <li
      className={styles.entry}
      data-kind={kind}
      data-source={source}
      id={eventElementId(event.id)}
      tabIndex={-1}
    >
      <span className={styles.lead} aria-hidden="true">
        {lead}
      </span>
      <div className={styles.entryMain}>
        <p className={styles.entryLine}>
          <span className={styles.entryWho}>{line}</span>
          <Age at={event.at} text={text} />
        </p>
        {children}
      </div>
    </li>
  )
}

/** A message. Everyone's sit alike: the avatar, the name, the words. */
export function MessageBubble({
  event,
  text,
}: {
  event: MessageEvent
  text: EventText
}): React.JSX.Element {
  return (
    <Entry
      event={event}
      kind="message"
      text={text}
      lead={<Avatar name={event.actor.name} size="md" />}
      line={
        <>
          <b>
            <bdi>{text.name(event.actor)}</bdi>
          </b>
          <AdminTag event={event} text={text} />
        </>
      }
    >
      <p className={styles.body} dir="auto">
        {event.body}
      </p>
    </Entry>
  )
}

/** The viewer's message on its way: the same entry, marked as sending, with no age yet. */
export function SendingBubble({
  body,
  viewer,
  text,
}: {
  body: string
  viewer: Viewer
  text: EventText
}): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox.composer')
  return (
    <li className={styles.entry} data-kind="message" data-sending="" aria-busy="true">
      <span className={styles.lead} aria-hidden="true">
        <Avatar name={viewer.name} size="md" />
      </span>
      <div className={styles.entryMain}>
        <p className={styles.entryLine}>
          <span className={styles.entryWho}>
            <b>
              <bdi>{text.name(viewer)}</bdi>
            </b>
          </span>
          <span className={styles.sending}>{t('sending')}</span>
        </p>
        <p className={styles.body} dir="auto">
          {body}
        </p>
      </div>
    </li>
  )
}

/** A decision or a withdrawal: a quiet divider with its words and its age. */
export function StatusLine({
  event,
  text,
}: {
  event: StatusEvent
  text: EventText
}): React.JSX.Element {
  return (
    <li
      className={styles.statusEvent}
      data-outcome={event.status}
      id={eventElementId(event.id)}
      tabIndex={-1}
    >
      <span className={styles.statusWords}>
        {text.sentence(event)}
        <AdminTag event={event} text={text} />
        <Age at={event.at} text={text} />
      </span>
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

/** One save: who sent it, a muted line of what it changed, and its parts that open in place. */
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
    <Entry
      event={event}
      kind="change"
      source={event.source}
      text={text}
      lead={<Icon size={16} strokeWidth={1.75} />}
      line={
        <>
          <span>{text.sentence(event)}</span>
          <AdminTag event={event} text={text} />
        </>
      }
    >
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
      <div className={styles.changeBody} id={bodyId} hidden={!open}>
        {open && <ChangeParts parts={event.parts} readHref={readHref} />}
      </div>
    </Entry>
  )
}
