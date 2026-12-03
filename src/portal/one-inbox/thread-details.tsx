import { FileUp, PenLine, Trash2 } from 'lucide-react'
import { useFormatter, useLocale, useTranslations } from 'next-intl'
import { useId, useMemo, type ReactNode } from 'react'

import { Timeline, type TimelineLabels } from '@/components/arc/timeline/timeline'
import { Link } from '@/i18n/navigation'
import { CAIRO } from '@/lib/cairo-day'

import { CountedHeading } from './counted-heading'
import { OwnerRows } from './person-row'
import { changeEvents } from './thread-model'
import { TypeIcon } from './type-icon'
import type { ItemThread } from './types'
import type { EventText } from './use-event-text'
import styles from './details.module.css'

const useTimelineLabels = (): TimelineLabels => {
  const t = useTranslations('Portal.oneInbox.timeline')
  const format = useFormatter()
  return useMemo(
    () => ({
      today: t('today'),
      yesterday: t('yesterday'),
      updates: (n) => t('updates', { n }),
      digits: (value) => format.number(value, 'digits'),
      now: t('now'),
      justNow: t('justNow'),
      minutesShort: (n) => t('minutesShort', { n }),
      minutes: (n) => t('minutes', { n }),
      hoursShort: (n) => t('hoursShort', { n }),
      hours: (n) => t('hours', { n }),
      announce: (text) => t('announce', { text }),
    }),
    [t, format],
  )
}

/** Versions and edits only, newest first. A press shows the event in the thread. */
function ThreadTimeline({
  thread,
  text,
  now,
  onJump,
}: {
  thread: ItemThread
  text: EventText
  now: string
  onJump: (eventId: string) => void
}) {
  const t = useTranslations('Portal.oneInbox.details')
  const locale = useLocale()
  const labels = useTimelineLabels()
  const events = changeEvents(thread.events).map((event) => {
    const Icon =
      event.source === 'removal-request' ? Trash2 : event.version === 1 ? FileUp : PenLine
    return {
      id: event.id,
      at: event.at,
      title: text.plainSentence(event),
      meta: text.summary(event.parts),
      icon: <Icon size={14} strokeWidth={1.75} aria-hidden="true" />,
    }
  })
  if (events.length === 0) return null
  return (
    <section className={styles.section}>
      <h3 className={styles.heading}>{t('timeline')}</h3>
      <Timeline
        events={events}
        now={new Date(now).getTime()}
        label={t('timeline')}
        timeZone={CAIRO}
        locale={locale === 'ar' ? 'ar-EG' : 'en-US'}
        headingLevel={4}
        scrollToNew={false}
        labels={labels}
        onSelect={onJump}
      />
    </section>
  )
}

/** The sidebar of an item: the decision, the facts, the owners, the reviewers, then versions. */
export function ThreadDetails({
  thread,
  text,
  now,
  decision,
  reviewers,
  onJump,
}: {
  thread: ItemThread
  text: EventText
  now: string
  decision: ReactNode
  /** The assigned reviewers, after the facts. */
  reviewers: ReactNode
  onJump: (eventId: string) => void
}): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox')
  const factsId = useId()
  const ownersId = useId()
  const started = thread.events[0]
  return (
    <div className={styles.details}>
      {decision}
      <section className={styles.section} aria-labelledby={factsId}>
        <h3 className="sr-only" id={factsId}>
          {t('details.title')}
        </h3>
        <dl className={styles.facts}>
          <dt>{t('details.facts.type')}</dt>
          <dd>
            <TypeIcon type={thread.type} size={14} />
            {t(`types.${thread.type}`)}
          </dd>
          {thread.space !== undefined && (
            <>
              <dt>{t('details.facts.space')}</dt>
              <dd>{thread.space ? <bdi>{thread.space.name}</bdi> : t('details.newSpace')}</dd>
            </>
          )}
          {started && (
            <>
              <dt>{t('details.facts.started')}</dt>
              <dd>{text.ago(started.at)}</dd>
            </>
          )}
        </dl>
        {thread.links.live && (
          <p className={styles.links}>
            <Link href={thread.links.live}>{t('details.openLive')}</Link>
          </p>
        )}
      </section>
      <section className={styles.section} aria-labelledby={ownersId}>
        <CountedHeading
          id={ownersId}
          label={t('details.owners', { count: thread.owners.length })}
          count={thread.owners.length}
        />
        <OwnerRows owners={thread.owners} />
      </section>
      {reviewers}
      <ThreadTimeline thread={thread} text={text} now={now} onJump={onJump} />
    </div>
  )
}
