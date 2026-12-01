import {
  CircleCheck,
  CircleX,
  MessageCircle,
  PenLine,
  Send,
  Trash2,
  Undo2,
  type LucideIcon,
} from 'lucide-react'
import { useTranslations } from 'next-intl'

import { Avatar } from '@/components/arc/avatar/avatar'
import { Badge } from '@/components/arc/badge/badge'

import type { PendingDecision } from './inbox-state'
import { Countdown, UndoRing, usePendingLabel } from './pending-line'
import { isUnread, typeOf } from './thread-model'
import { TypeIcon } from './type-icon'
import type { InboxRow, ItemStatus, ThreadRow } from './types'
import type { EventText } from './use-event-text'
import styles from './inbox-list.module.css'

/** The words of a row's title; the applicants row writes its count. */
export function useRowTitle() {
  const t = useTranslations('Portal.oneInbox.applicants')
  return (row: InboxRow) => {
    if (row.nature === 'thread') return row.title
    if (row.nature === 'update') return row.text
    return t('title', { n: row.courses.reduce((sum, course) => sum + course.count, 0) })
  }
}

const STATUS_ICONS: Record<ItemStatus, LucideIcon> = {
  sent: Send,
  edits: PenLine,
  discussion: MessageCircle,
  removal: Trash2,
  published: CircleCheck,
  declined: CircleX,
  removed: Trash2,
  withdrawn: Undo2,
}

/** The age in a few letters; the full time shows on hover and is what a screen reader says. */
function Age({ at, text }: { at: string; text: EventText }) {
  return (
    <time className={styles.age} dateTime={at} title={text.fullTime(at)}>
      <span aria-hidden="true">{text.shortAge(at)}</span>
      <span className="sr-only">{text.ago(at)}</span>
    </time>
  )
}

function UnreadDot() {
  return <span className={styles.dot} aria-hidden="true" />
}

/** The title is the main text of a row. An unread row says so before it. */
function Title({ row }: { row: InboxRow }) {
  const t = useTranslations('Portal.oneInbox')
  const title = useRowTitle()
  return (
    <span className={styles.title} dir="auto">
      {isUnread(row) && <span className="sr-only">{t('unread')}: </span>}
      {title(row)}
    </span>
  )
}

/** The one chip of a row: its status, or the decision that waits. Only a removal asks in colour. */
function RowChip({ row, pending }: { row: ThreadRow; pending: PendingDecision | undefined }) {
  const t = useTranslations('Portal.oneInbox.status')
  const label = usePendingLabel()
  if (pending) {
    return (
      <Badge size="sm" icon={<UndoRing endsAt={pending.endsAt} />}>
        <span className={styles.pending}>
          {label(pending)} <Countdown endsAt={pending.endsAt} />
        </span>
      </Badge>
    )
  }
  const Icon = STATUS_ICONS[row.status]
  return (
    <Badge
      size="sm"
      tone={row.status === 'removal' ? 'warning' : 'neutral'}
      icon={<Icon size={12} strokeWidth={2} aria-hidden="true" />}
      data-status={row.status}
    >
      {t(row.status)}
    </Badge>
  )
}

/** Who and what kind, the title, the latest thing that happened, then the status. */
function ThreadRowLines({
  row,
  pending,
  text,
}: {
  row: ThreadRow
  pending: PendingDecision | undefined
  text: EventText
}) {
  const t = useTranslations('Portal.oneInbox')
  const [owner = '', ...others] = row.owners
  return (
    <>
      <span className={styles.tile} aria-hidden="true">
        <Avatar name={owner} size="md" />
      </span>
      <span className={styles.who}>
        <bdi className={styles.owner}>{owner}</bdi>
        {others.length > 0 && (
          <span className={styles.muted}>{t('moreOwners', { n: others.length })}</span>
        )}
        <span className={styles.kind}>{t(`types.${row.type}`)}</span>
      </span>
      <Age at={row.at} text={text} />
      <Title row={row} />
      <span className={styles.preview}>
        <bdi>{text.preview(row.last, owner)}</bdi>
      </span>
      <span className={styles.foot}>
        <RowChip row={row} pending={pending} />
        {row.space && row.space.name !== row.title && (
          <bdi className={styles.space}>{row.space.name}</bdi>
        )}
        {row.unread > 0 && (
          <span className={styles.unread}>
            {t('newCount', { n: row.unread })}
            <UnreadDot />
          </span>
        )}
      </span>
    </>
  )
}

/** An applicants row and an update are two lines: the title, then what it is. */
function PlainRowLines({ row, text }: { row: Exclude<InboxRow, ThreadRow>; text: EventText }) {
  const t = useTranslations('Portal.oneInbox.types')
  const type = typeOf(row) ?? 'update'
  return (
    <>
      <span className={styles.tile} aria-hidden="true">
        <TypeIcon type={type} size={18} />
      </span>
      <Title row={row} />
      <Age at={row.at} text={text} />
      <span className={styles.foot}>
        <span className={styles.detail}>
          {t(type)}
          {row.nature === 'applicants' && (
            <>
              {' · '}
              {row.courses.map((course, index) => (
                <bdi key={course.title}>
                  {index > 0 ? ' · ' : ''}
                  {course.title}
                </bdi>
              ))}
            </>
          )}
        </span>
        {row.unread && (
          <span className={styles.unread}>
            <UnreadDot />
          </span>
        )}
      </span>
    </>
  )
}

/**
 * One item of the list, in the order of an Arc inbox row. The words carry
 * everything: the tile and the colour only repeat them.
 */
export function InboxRowView({
  row,
  pending,
  text,
}: {
  row: InboxRow
  pending: PendingDecision | undefined
  text: EventText
}): React.JSX.Element {
  return (
    <span className={styles.row} data-nature={row.nature} data-unread={isUnread(row) || undefined}>
      {row.nature === 'thread' ? (
        <ThreadRowLines row={row} pending={pending} text={text} />
      ) : (
        <PlainRowLines row={row} text={text} />
      )}
    </span>
  )
}
