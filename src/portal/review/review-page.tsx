import config from '@payload-config'
import { ChevronLeft } from 'lucide-react'
import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { notFound } from 'next/navigation'
import { getPayload } from 'payload'

import { isAdminUser } from '@/access'
import { ScrollArea } from '@/components/arc/scroll-area/scroll-area'
import { Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { currentReader } from '@/lib/reader'
import { recordIdOf } from '@/lib/record-id'
import { REVIEWED } from '@/lib/reviewed-collections'
import type { ReviewedCollection } from '@/lib/reviewed-fields'
import { PortalEmptyState } from '@/portal/feedback/empty-state'

import { reviewPane } from './pane-data'
import { reviewKey, reviewPath } from './review-key'
import { ReviewList } from './review-list'
import { ReviewPaneView } from './review-pane'
import { reviewRows } from './review-rows'
import styles from './review.module.css'

const COLLECTIONS: readonly string[] = REVIEWED.map(({ collection }) => collection)

export const reviewMetadata = async (): Promise<Metadata> => {
  const t = await getTranslations('Portal.review')
  return { title: t('title'), robots: { index: false } }
}

/**
 * To review: the admin's list of what waits, oldest first, and the pane of one
 * row. `/spaces/review` shows the oldest row's pane; the pane route shows the
 * row it names. Under 700 px the CSS shows only the list on the first route
 * and only the pane on the second. Anyone but an admin, a collection that is
 * not reviewed, a bad id and a missing document all get not found.
 */
export async function ReviewPage({
  locale,
  target,
}: {
  locale: Locale
  target: { collection: string; id: string } | null
}): Promise<React.JSX.Element> {
  const user = await currentReader()
  if (!user || !isAdminUser(user)) notFound()
  const picked = target && {
    collection: target.collection as ReviewedCollection,
    id: recordIdOf(target.id),
  }
  if (target && (!COLLECTIONS.includes(target.collection) || picked?.id === null)) notFound()
  const [t, payload] = await Promise.all([getTranslations('Portal.review'), getPayload({ config })])
  const rows = await reviewRows(payload, user, locale)
  const oldest = rows[0]
  const shown = picked
    ? { collection: picked.collection, id: picked.id as number }
    : oldest && { collection: oldest.collection, id: oldest.id }
  const pane = shown ? await reviewPane(payload, user, shown, locale) : null
  if (target && !pane) notFound()
  const selected = shown ? reviewKey(shown.collection, shown.id) : null
  return (
    <div className={styles.review} data-review-view={target ? 'pane' : 'list'}>
      {target && (
        <Link href="/spaces/review" className={styles.back} data-review-back>
          <ChevronLeft size={16} aria-hidden="true" className={styles.backIcon} />
          {t('back')}
        </Link>
      )}
      <h1 className={styles.heading} tabIndex={-1} data-review-heading>
        {t('title')}
      </h1>
      {rows.length === 0 && !pane ? (
        <PortalEmptyState title={t('empty.title')} body={t('empty.body')} />
      ) : (
        <div className={styles.columns}>
          <ScrollArea
            className={styles.listColumn}
            viewportTabIndex={-1}
            scrollLabel={t('listLabel')}
            data-review-column="list"
          >
            {rows.length > 0 ? (
              <ReviewList rows={rows} selected={selected} now={new Date()} locale={locale} />
            ) : (
              <p className={styles.empty}>{t('empty.title')}</p>
            )}
          </ScrollArea>
          <ScrollArea
            className={styles.paneColumn}
            viewportClassName={styles.paneViewport}
            viewportTabIndex={-1}
            scrollLabel={t('pane')}
            data-review-column="pane"
          >
            {pane && (
              <ReviewPaneView
                key={reviewKey(pane.collection, pane.id)}
                pane={pane}
                user={user}
                rows={rows.map((row) => ({
                  key: reviewKey(row.collection, row.id),
                  path: reviewPath(row.collection, row.id),
                }))}
              />
            )}
          </ScrollArea>
        </div>
      )}
    </div>
  )
}
