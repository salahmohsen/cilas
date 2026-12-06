import { CircleCheck, ListFilter } from 'lucide-react'
import { useFormatter, useTranslations } from 'next-intl'
import type { Ref } from 'react'

import { Alert } from '@/components/arc/alert/alert'
import { Button } from '@/components/arc/button/button'
import { ScrollArea } from '@/components/arc/scroll-area/scroll-area'
import { EmptyState } from '@/components/arc/empty-state/empty-state'
import { TriageList, type TriageListHandle } from '@/components/sdk/triage-list'

import type { PendingDecision } from './pending-decisions'
import { InboxRowView, useRowTitle } from './inbox-row'
import { flatRows, type RowGroups } from './thread-model'
import type { InboxFeed, InboxRow } from './types'
import type { EventText } from './use-event-text'
import styles from './inbox-list.module.css'

const GROUPS = ['open', 'closed', 'older', 'updates'] as const

/** The list column: feeds that failed, then the rows in their groups, or why there are none. */
export function InboxList({
  listRef,
  groups,
  allDone,
  failed,
  pending,
  selected,
  text,
  onSelect,
  onOpen,
  onShowUpdates,
  onClearFilters,
  onRetry,
}: {
  listRef: Ref<TriageListHandle>
  groups: RowGroups
  /** Nothing is open and nothing is unread, and no filter hides a row. */
  allDone: boolean
  failed: readonly InboxFeed[]
  pending: Record<string, PendingDecision>
  selected: string | null
  text: EventText
  onSelect: (key: string) => void
  onOpen: (key: string) => void
  /** Absent when there is no update to show. */
  onShowUpdates: (() => void) | undefined
  onClearFilters: () => void
  onRetry: () => void
}): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox')
  const format = useFormatter()
  const title = useRowTitle()
  const none = flatRows(groups).length === 0

  const item = (row: InboxRow) => ({
    value: row.key,
    textValue: title(row),
    content: <InboxRowView row={row} pending={pending[row.key]} text={text} />,
  })

  return (
    <>
      {failed.map((feed) => (
        <div key={feed} className={styles.alert}>
          <Alert tone="warning" title={t(`error.${feed}`)}>
            {/* The alert writes its children in a paragraph: only inline parts fit. */}
            <span className={styles.alertBody}>{t('error.body')}</span>
            <Button type="button" variant="secondary" size="sm" onClick={onRetry}>
              {t('error.retry')}
            </Button>
          </Alert>
        </div>
      ))}
      {/* Arc writes the title of an empty state as a third-level heading. */}
      {(allDone || none) && <h2 className="sr-only">{t('listLabel')}</h2>}
      {allDone ? (
        <EmptyState
          className={styles.empty}
          icon={<CircleCheck size={20} aria-hidden="true" />}
          title={t('empty.title')}
          description={t('empty.body')}
          action={
            onShowUpdates && (
              <Button type="button" variant="secondary" onClick={onShowUpdates}>
                {t('empty.showUpdates')}
              </Button>
            )
          }
        />
      ) : none ? (
        <EmptyState
          className={styles.empty}
          icon={<ListFilter size={20} aria-hidden="true" />}
          title={t('empty.noRows')}
          description={t('empty.noRowsBody')}
          action={
            <Button type="button" variant="secondary" onClick={onClearFilters}>
              {t('empty.clear')}
            </Button>
          }
        />
      ) : (
        <ScrollArea
          className={styles.scroll}
          viewportClassName={styles.scrollViewport}
          fade={0}
          viewportTabIndex={-1}
          scrollLabel={t('listLabel')}
        >
          <TriageList
            ref={listRef}
            label={t('listLabel')}
            value={selected}
            onSelect={onSelect}
            onOpen={onOpen}
            groups={GROUPS.filter((group) => groups[group].length > 0).map((group) => ({
              id: group,
              heading: `${t(`groups.${group}`)} (${format.number(groups[group].length, 'digits')})`,
              items: groups[group].map(item),
            }))}
          />
        </ScrollArea>
      )}
    </>
  )
}
