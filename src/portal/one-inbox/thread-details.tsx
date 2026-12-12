import { useLocale, useTranslations } from 'next-intl'
import { useId, type ReactNode } from 'react'

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/arc/tabs/tabs'
import { Link } from '@/i18n/navigation'
import { isRtl, localeOf } from '@/i18n/routing'
import underline from '@/portal/theme/underline-tabs.module.css'

import { CountedHeading } from './counted-heading'
import { HistoryList } from './history-list'
import { OwnerRows } from './person-row'
import { TypeIcon } from './type-icon'
import type { ItemThread } from './types'
import type { EventText } from './use-event-text'
import styles from './details.module.css'

export type DetailsTab = 'details' | 'history'

/**
 * The sidebar of an item: the decision, then two tabs. Details holds the facts,
 * the owners and the reviewers; History holds the versions and edits.
 */
export function ThreadDetails({
  thread,
  text,
  now,
  decision,
  reviewers,
  tab,
  onTab,
  onJump,
}: {
  thread: ItemThread
  text: EventText
  now: string
  decision: ReactNode
  /** The assigned reviewers, after the facts. */
  reviewers: ReactNode
  /** The chosen tab. The caller keeps it, so it stays from item to item. */
  tab: DetailsTab
  onTab: (tab: DetailsTab) => void
  onJump: (eventId: string) => void
}): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox')
  const locale = localeOf(useLocale())
  const factsId = useId()
  const ownersId = useId()
  const started = thread.events[0]
  return (
    <div className={styles.details}>
      {decision}
      <Tabs
        className={styles.tabs}
        // Without it Radix writes dir="ltr" on the root, and the arrows run the wrong way.
        dir={isRtl(locale) ? 'rtl' : 'ltr'}
        value={tab}
        onValueChange={(value) => onTab(value as DetailsTab)}
      >
        <div className={`${underline.tabs} ${styles.tabList}`}>
          <TabsList aria-label={t('details.title')}>
            <TabsTrigger value="details">{t('details.title')}</TabsTrigger>
            <TabsTrigger value="history">{t('details.history')}</TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="details" className={styles.tabPanel}>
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
        </TabsContent>
        <TabsContent value="history" className={`${styles.tabPanel} ${styles.section}`}>
          <HistoryList thread={thread} text={text} now={now} onJump={onJump} />
        </TabsContent>
      </Tabs>
    </div>
  )
}
