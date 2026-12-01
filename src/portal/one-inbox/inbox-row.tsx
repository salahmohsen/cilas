import { useTranslations } from 'next-intl'

import type { PendingDecision } from './inbox-state'
import { Countdown, usePendingLabel } from './pending-line'
import { isUnread, typeOf } from './thread-model'
import { TypeIcon } from './type-icon'
import type { InboxRow } from './types'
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

/**
 * One item of the list: the type icon and word, the title as the main line,
 * the status, the owners, the age and what is new. The words carry everything;
 * the colour of the icon only repeats the type.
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
  const t = useTranslations('Portal.oneInbox')
  const title = useRowTitle()
  const label = usePendingLabel()
  const type = typeOf(row) ?? 'update'
  const unread = isUnread(row)
  return (
    <span
      className={styles.row}
      data-nature={row.nature}
      data-unread={unread || undefined}
      data-pending={pending ? '' : undefined}
    >
      <span className={styles.icon}>
        <TypeIcon type={type} size={18} />
      </span>
      <span className={styles.title} dir="auto">
        {unread && <span className="sr-only">{t('unread')}: </span>}
        {title(row)}
      </span>
      <span className={styles.age}>{text.ago(row.at)}</span>
      {pending ? (
        <span className={styles.meta}>
          <span>{label(pending)}</span>
          <Countdown endsAt={pending.endsAt} />
        </span>
      ) : (
        <span className={styles.meta}>
          <span className={styles.typeWord}>{t(`types.${type}`)}</span>
          {row.nature === 'thread' && (
            <>
              <span data-status={row.status}>{t(`status.${row.status}`)}</span>
              <span className={styles.owners}>
                {row.owners.map((owner, index) => (
                  <bdi key={owner}>
                    {owner}
                    {index < row.owners.length - 1 ? ' ·' : ''}
                  </bdi>
                ))}
              </span>
            </>
          )}
        </span>
      )}
      {row.nature === 'thread' && !pending && (
        <span className={styles.preview}>
          {row.unread > 0 && (
            <span className={styles.newCount}>{t('newCount', { n: row.unread })} · </span>
          )}
          <bdi>{text.preview(row.last)}</bdi>
        </span>
      )}
      {unread && <span className={styles.dot} aria-hidden="true" />}
    </span>
  )
}
