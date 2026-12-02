import { ChevronDown, FileUp, Lock, PenLine, Trash2, type LucideIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useId, type ReactNode } from 'react'

import { Avatar } from '@/components/arc/avatar/avatar'

import { Age } from './age'
import { ChangeParts } from './change-parts'
import type { ChangeEvent, MessageEvent, ReviewerEvent, StatusEvent, Viewer } from './types'
import type { EventText } from './use-event-text'
import styles from './thread.module.css'

/** The element of an event in the thread, which the Details timeline jumps to. */
export const eventElementId = (eventId: string) => `inbox-event-${eventId}`

/** The tag of a side that is not the owner's: Admin, or Reviewer. Never on the viewer's own entries. */
const SIDE_TAGS = { admin: 'adminTag', reviewer: 'reviewerTag' } as const

function SideTag({ event, text }: { event: { actor: MessageEvent['actor'] }; text: EventText }) {
  const t = useTranslations('Portal.oneInbox')
  const side = event.actor.side
  if (side === 'owner' || text.isSelf(event.actor)) return null
  return (
    <span className={styles.adminTag} data-side={side}>
      {t(SIDE_TAGS[side])}
    </span>
  )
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
          <SideTag event={event} text={text} />
        </>
      }
    >
      <p className={styles.body} dir="auto">
        {event.body}
      </p>
    </Entry>
  )
}

/** The Internal note mark: a lock and the words, in amber. */
function NoteTag(): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox')
  return (
    <span className={styles.noteTag}>
      <Lock size={12} aria-hidden="true" />
      {t('internalNote')}
    </span>
  )
}

/**
 * An internal note: an amber card beside the writer's avatar, with who wrote
 * it, the Internal note mark and its age above the words. Only admins and
 * assigned reviewers ever get one.
 */
export function NoteCard({
  event,
  text,
}: {
  event: MessageEvent
  text: EventText
}): React.JSX.Element {
  return (
    <li
      className={styles.noteRow}
      data-kind="message"
      data-visibility="internal"
      id={eventElementId(event.id)}
      tabIndex={-1}
    >
      <Avatar name={event.actor.name} size="sm" aria-hidden="true" />
      <div className={styles.noteCard}>
        <p className={styles.noteMeta}>
          <b>
            <bdi>{text.name(event.actor)}</bdi>
          </b>
          <SideTag event={event} text={text} />
          <NoteTag />
          <Age at={event.at} text={text} />
        </p>
        <p className={styles.noteBody} dir="auto">
          {event.body}
        </p>
      </div>
    </li>
  )
}

/** The viewer's message or note on its way: the same entry, marked as sending, with no age yet. */
export function SendingBubble({
  body,
  note,
  viewer,
  text,
}: {
  body: string
  /** An internal note: it shows as a note card. */
  note: boolean
  viewer: Viewer
  text: EventText
}): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox.composer')
  const who = (
    <b>
      <bdi>{text.name(viewer)}</bdi>
    </b>
  )
  if (note) {
    return (
      <li className={styles.noteRow} data-kind="message" data-sending="" aria-busy="true">
        <Avatar name={viewer.name} size="sm" aria-hidden="true" />
        <div className={styles.noteCard}>
          <p className={styles.noteMeta}>
            {who}
            <NoteTag />
            <span className={styles.sending}>{t('sending')}</span>
          </p>
          <p className={styles.noteBody} dir="auto">
            {body}
          </p>
        </div>
      </li>
    )
  }
  return (
    <li className={styles.entry} data-kind="message" data-sending="" aria-busy="true">
      <span className={styles.lead} aria-hidden="true">
        <Avatar name={viewer.name} size="md" />
      </span>
      <div className={styles.entryMain}>
        <p className={styles.entryLine}>
          <span className={styles.entryWho}>{who}</span>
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
        <SideTag event={event} text={text} />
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

/** A reviewer assigned, taken off, or their initial approval: a quiet divider like a status. */
export function ReviewerLine({
  event,
  text,
}: {
  event: ReviewerEvent
  text: EventText
}): React.JSX.Element {
  return (
    <li
      className={styles.statusEvent}
      data-reviewer={event.move}
      id={eventElementId(event.id)}
      tabIndex={-1}
    >
      <span className={styles.statusWords}>
        {text.sentence(event)}
        <Age at={event.at} text={text} />
      </span>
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
}: {
  event: ChangeEvent
  text: EventText
  open: boolean
  onToggle: (open: boolean) => void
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
          <SideTag event={event} text={text} />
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
        {open && <ChangeParts parts={event.parts} />}
      </div>
    </Entry>
  )
}
