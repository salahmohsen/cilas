import Image from 'next/image'
import { getFormatter, getTranslations } from 'next-intl/server'

import { ButtonGroup } from '@/components/arc/button-group/button-group'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/arc/tabs/tabs'
import type { Locale } from '@/i18n/routing'
import { numberingSystemOf } from '@/lib/digits'
import { mediaCover } from '@/lib/media-image'
import type { Media } from '@/payload-types'
import { ownerMoveAction } from '@/portal/document/owner-actions'
import { OwnerActionsBar } from '@/portal/document/owner-actions-bar'
import type { ReviewedRead } from '@/portal/review/read-document'
import { ReviewMoves } from '@/portal/review/review-history'

import type { ListCollection } from './groups'
import { itemActionsOf } from './item-actions'
import { StatusTags, untitledKeyOf } from './list-row'
import styles from './lists.module.css'

/** The text of a localized field as the panel read it, or null. */
const textOf = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : null)

/**
 * What the side panel shows of one document, read-only, in Product listing's
 * order: the cover with the status tags on it, the title, the subtitle, when it
 * was last updated, its buttons (Open, Preview when live, Edit) and the owner's
 * moves, then Details and History. Editing happens in the dashboard, which
 * Edit opens. An item under review never shows here: it opens in the Inbox.
 */
export async function ListPanelBody({
  collection,
  id,
  read,
  facts,
  viewer,
  locale,
}: {
  collection: ListCollection
  id: number
  read: ReviewedRead<ListCollection>
  /** The row's facts on the list, as Details. */
  facts: readonly string[]
  viewer: 'owner' | 'admin'
  locale: Locale
}): Promise<React.JSX.Element> {
  const [t, format] = await Promise.all([getTranslations('Portal'), getFormatter()])
  // The copy its card shows: an admin sees what was approved (an item waiting on the admin opens in the Inbox), an owner their newest writing.
  const shown = (viewer === 'admin' ? read.main : read.latest) as unknown as Record<string, unknown>
  const title = textOf(shown.title) ?? t(untitledKeyOf(collection))
  const subtitle = textOf(shown.subtitle)
  const cover = mediaCover((shown.cover_image ?? null) as Media | null)
  const slug = read.main.slug
  const live = read.main._status === 'published' && Boolean(slug)
  const actions = itemActionsOf({
    collection,
    id,
    key: read.key,
    viewer,
    slug: live ? slug : null,
    t,
    tEdit: t('document.edit'),
    locale,
  })
  return (
    <div className={styles.panel}>
      <div className={styles.panelHead}>
        <div className={styles.panelCover} data-slot>
          {cover && (
            <Image
              src={cover.url}
              alt=""
              fill
              sizes="340px"
              style={{ objectPosition: `${cover.focalX ?? 50}% ${cover.focalY ?? 50}%` }}
            />
          )}
          <span className={styles.tags}>
            <StatusTags statusKey={read.key} t={t} />
          </span>
        </div>
        <h3 className={styles.panelTitle}>
          <bdi>{title}</bdi>
        </h3>
        {subtitle && (
          <p className={styles.panelSubtitle}>
            <bdi>{subtitle}</bdi>
          </p>
        )}
        <p className={styles.panelUpdated}>
          {t('lists.meta.updated', {
            when: format.relativeTime(new Date(read.updatedAt), {
              numberingSystem: numberingSystemOf(locale),
            }),
          })}
        </p>
        <ButtonGroup label={t('lists.panel.actions')} size="sm" items={actions} />
        {viewer === 'owner' && (
          <OwnerActionsBar
            collection={collection}
            id={id}
            statusKey={read.key}
            act={ownerMoveAction}
          />
        )}
      </div>
      <Tabs defaultValue="details">
        <TabsList aria-label={t('lists.panel.sections')}>
          <TabsTrigger value="details">{t('lists.panel.details')}</TabsTrigger>
          <TabsTrigger value="history">{t('lists.panel.history')}</TabsTrigger>
        </TabsList>
        <TabsContent value="details" className={styles.panelSection}>
          {facts.length > 0 ? (
            <ul className={styles.facts}>
              {facts.map((fact) => (
                <li key={fact}>{fact}</li>
              ))}
            </ul>
          ) : (
            <p className={styles.facts}>{t('lists.panel.noDetails')}</p>
          )}
        </TabsContent>
        <TabsContent value="history" className={styles.panelSection}>
          <ReviewMoves rows={read.history} locale={locale} />
        </TabsContent>
      </Tabs>
    </div>
  )
}
