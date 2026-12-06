import { useTranslations } from 'next-intl'

import { Avatar } from '@/components/arc/avatar/avatar'
import { Badge } from '@/components/arc/badge/badge'

import { Age } from './age'
import type { PendingDecision } from './pending-decisions'
import { RequestStateBadge } from './session-request-state'
import { Countdown, UndoRing, usePendingLabel } from './pending-line'
import { StatusChip } from './status-chip'
import { isUnread, typeOf } from './thread-model'
import { TypeIcon } from './type-icon'
import type { InboxRow, ThreadRow } from './types'
import type { EventText } from './use-event-text'
import styles from './inbox-list.module.css'

/** The words of a row that a search finds: its title, owners, space and latest event. */
export function useSearchText(text: EventText) {
  const title = useRowTitle()
  return (row: InboxRow) => {
    if (row.nature === 'applicants') {
      return [title(row), ...row.courses.map((course) => course.title)].join(' ')
    }
    if (row.nature === 'update') return title(row)
    if (row.nature === 'sessions') {
      const { course, fellows, entries } = row.request
      return [title(row), course.title, ...fellows, ...entries.map((entry) => entry.title)].join(
        ' ',
      )
    }
    return [row.title, ...row.owners, row.space?.name, text.preview(row.last)].join(' ')
  }
}

/** The words of a row's title; the applicants row writes its count. */
export function useRowTitle() {
  const t = useTranslations('Portal.oneInbox.applicants')
  const kinds = useTranslations('Notifications.kinds')
  const sessions = useTranslations('Portal.oneInbox.sessions')
  return (row: InboxRow) => {
    if (row.nature === 'thread') return row.title
    if (row.nature === 'sessions') return sessions('title', { course: row.request.course.title })
    // A note with no words of its own is named by its kind.
    if (row.nature === 'update') return row.text || kinds(row.kind)
    return t('title', { n: row.courses.reduce((sum, course) => sum + course.count, 0) })
  }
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

/** The one chip of a row: its status, or the decision that waits. */
function RowChip({ row, pending }: { row: ThreadRow; pending: PendingDecision | undefined }) {
  const label = usePendingLabel()
  if (!pending || pending.state === 'failed') return <StatusChip status={row.status} />
  return (
    <Badge size="sm" icon={<UndoRing pending={pending} />}>
      <span className={styles.pending}>
        {label(pending)} <Countdown pending={pending} />
      </span>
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
        <Avatar name={owner} size="sm" />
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

/** An applicants row, a session request and an update are two lines: the title, then what it is. */
function PlainRowLines({ row, text }: { row: Exclude<InboxRow, ThreadRow>; text: EventText }) {
  const t = useTranslations('Portal.oneInbox.types')
  const kinds = useTranslations('Notifications.kinds')
  const type = typeOf(row)
  const sessions = useTranslations('Portal.oneInbox.sessions')
  return (
    <>
      <span className={styles.tile} aria-hidden="true">
        <TypeIcon type={type} size={16} />
      </span>
      <Title row={row} />
      <Age at={row.at} text={text} />
      <span className={styles.foot}>
        {row.nature === 'sessions' && <RequestStateBadge state={row.request.state} />}
        <span className={styles.detail}>
          {row.nature === 'update'
            ? kinds(row.kind)
            : row.nature === 'sessions'
              ? sessions('count', { n: row.request.entries.length })
              : t(type)}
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
