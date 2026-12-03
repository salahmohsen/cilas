import { FileUp, PenLine, Trash2 } from 'lucide-react'
import { useFormatter, useLocale, useTranslations } from 'next-intl'
import { useId } from 'react'

import { numberingSystemOf } from '@/lib/digits'

import { historyGroups, type HistoryDay } from './thread-model'
import type { ChangeEvent, ItemThread } from './types'
import type { EventText } from './use-event-text'
import styles from './history-list.module.css'

/** Versions and edits only, newest first, one line each. A press shows the event in the thread. */
export function HistoryList({
  thread,
  text,
  now,
  onJump,
}: {
  thread: ItemThread
  text: EventText
  now: string
  onJump: (eventId: string) => void
}): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox')
  const groups = historyGroups(thread.events, now)
  if (groups.length === 0) return <p className={styles.empty}>{t('details.noHistory')}</p>
  return (
    <div className={styles.history}>
      {groups.map(({ day, events }) => (
        <Group key={day} day={day} events={events} text={text} onJump={onJump} />
      ))}
    </div>
  )
}

function Group({
  day,
  events,
  text,
  onJump,
}: {
  day: HistoryDay
  events: ChangeEvent[]
  text: EventText
  onJump: (eventId: string) => void
}) {
  const t = useTranslations('Portal.oneInbox.timeline')
  const format = useFormatter()
  const numberingSystem = numberingSystemOf(useLocale())
  const headingId = useId()
  /** The time for today, else the short date: the heading says only which days these are. */
  const shortTime = (at: string) =>
    format.dateTime(
      new Date(at),
      day === 'today'
        ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', numberingSystem }
        : { month: 'short', day: 'numeric', numberingSystem },
    )
  return (
    <section>
      <h4 className={styles.day} id={headingId}>
        {t(day)}
      </h4>
      <ol className={styles.rows} aria-labelledby={headingId}>
        {events.map((event) => {
          const Icon =
            event.source === 'removal-request' ? Trash2 : event.version === 1 ? FileUp : PenLine
          const full = text.fullTime(event.at)
          return (
            <li key={event.id}>
              <button type="button" className={styles.row} onClick={() => onJump(event.id)}>
                <span className={styles.icon}>
                  <Icon size={14} strokeWidth={1.75} aria-hidden="true" />
                </span>
                <span className={styles.sentence}>{text.plainSentence(event)}</span>
                <time className={styles.time} dateTime={event.at} title={full} aria-hidden="true">
                  {shortTime(event.at)}
                </time>
                <span className="sr-only">, {full}</span>
              </button>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
