import { getTranslations } from 'next-intl/server'

import buttonStyles from '@/components/arc/button/button.module.css'
import { ButtonGroup } from '@/components/arc/button-group/button-group'
import { PubChevron } from '@/components/pub-chevron'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/arc/tabs/tabs'
import type { Locale } from '@/i18n/routing'
import { applicantsHref, localizedLink } from '@/lib/document-href'
import { mediaCover } from '@/lib/media-image'
import { nextAction } from '@/lib/review-status'
import type { Media } from '@/payload-types'
import { ownerMoveAction } from '@/portal/document/owner-actions'
import { OwnerActionsBar } from '@/portal/document/owner-actions-bar'
import type { ReviewedRead } from '@/portal/review/read-document'
import { ReviewMoves } from '@/portal/review/review-history'
import quiet from '@/portal/theme/quiet-link.module.css'
import underline from '@/portal/theme/underline-tabs.module.css'

import type { ListCollection } from './groups'
import { itemActionsOf } from './item-actions'
import { ItemArt, untitledKeyOf } from './list-row'
import { shownCopy } from './rows'
import { StatusTags } from './status-tags'
import styles from './lists.module.css'

/** The text of a localized field as the panel read it, or null. */
const textOf = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : null)

const primaryButton = `${buttonStyles.button} ${buttonStyles.primary} ${buttonStyles.sm}`

/**
 * What the side panel shows of one document, read-only, the copy its card
 * shows (`shownCopy`): the cover or its tile, every status tag, the title,
 * the subtitle and the line about what happens next; then the actions, the
 * first (Review for an item under review, else Open) as the one primary
 * button and the rest (Preview when live, Edit when the reader may change
 * it) beside it, the applicants that wait, and the owner's moves; then
 * Details and History. The list's cards and rows hold no action of their own.
 */
export async function ListPanelBody({
  collection,
  id,
  read,
  facts,
  applicants,
  viewer,
  locale,
}: {
  collection: ListCollection
  id: number
  read: ReviewedRead<ListCollection>
  /** The row's facts on the list, as Details. */
  facts: readonly string[]
  /** How many applicants of a course wait. */
  applicants: number
  viewer: 'owner' | 'admin'
  locale: Locale
}): Promise<React.JSX.Element> {
  const t = await getTranslations('Portal')
  const shown = shownCopy(viewer, read.key, read.main, read.latest) as unknown as Record<
    string,
    unknown
  >
  const title = textOf(shown.title) ?? t(untitledKeyOf(collection))
  const subtitle = textOf(shown.subtitle)
  const cover = mediaCover((shown.cover_image ?? null) as Media | null)
  const slug = read.main.slug
  const live = read.main._status === 'published' && Boolean(slug)
  const next = nextAction(read.key, viewer, Boolean(read.history.at(-1)?.note))
  const [primary, ...others] = itemActionsOf({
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
      <div className={styles.panelCover} data-slot>
        <ItemArt
          collection={collection}
          cover={
            cover
              ? { url: cover.url, position: `${cover.focalX ?? 50}% ${cover.focalY ?? 50}%` }
              : null
          }
          sizes="360px"
        />
      </div>
      <div className={styles.panelHead}>
        <StatusTags statusKey={read.key} t={t} />
        <h3 className={styles.panelTitle}>
          <bdi>{title}</bdi>
        </h3>
        {subtitle && (
          <p className={styles.panelSubtitle}>
            <bdi>{subtitle}</bdi>
          </p>
        )}
        {next && (
          <p className={styles.panelNext} data-next-action>
            {t(next.labelKey)}
          </p>
        )}
      </div>
      <div className={styles.panelActions}>
        <div className={styles.panelButtons}>
          {primary && (
            <a href={primary.href} className={primaryButton} data-key={primary.id}>
              {primary.icon}
              {primary.label}
            </a>
          )}
          {others.length > 0 && (
            <ButtonGroup label={t('lists.panel.actions')} size="sm" items={others} />
          )}
        </div>
        {applicants > 0 && (
          <a
            href={localizedLink(applicantsHref({ course: id }), locale)}
            className={quiet.link}
            data-applicants
          >
            <span>{t('lists.meta.applicants', { count: applicants })}</span>
            <PubChevron />
          </a>
        )}
        {viewer === 'owner' && (
          <OwnerActionsBar
            collection={collection}
            id={id}
            statusKey={read.key}
            act={ownerMoveAction}
          />
        )}
      </div>
      <Tabs defaultValue="details" className={underline.tabs}>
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
