import { ExternalLink, FileText, Pencil } from 'lucide-react'
import { getFormatter, getTranslations } from 'next-intl/server'

import { Badge } from '@/components/arc/badge/badge'
import { ButtonGroup, type ButtonGroupItem } from '@/components/arc/button-group/button-group'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/arc/tabs/tabs'
import type { Locale } from '@/i18n/routing'
import { documentHref, localizedLink } from '@/lib/document-href'
import { detailPath } from '@/lib/paths'
import { nextAction, statusBadge } from '@/lib/review-status'
import { ownerMoveAction } from '@/portal/document/owner-actions'
import { OwnerActionsBar } from '@/portal/document/owner-actions-bar'
import { ownerMayEdit } from '@/portal/document/owner-buttons'
import type { ReviewedRead } from '@/portal/review/read-document'
import { ReviewMoves } from '@/portal/review/review-history'

import type { ListCollection } from './groups'
import { rowMetaOf } from './list-row'
import styles from './lists.module.css'
import type { ListRow } from './rows'
import { STATUS_ICONS } from './status-icons'

/**
 * What the side panel shows of one document, read-only: its status and the
 * next step, Open, Preview (when live) and Edit, the owner's moves, then
 * Details and History. Editing happens in the dashboard, which Edit opens.
 */
export async function ListPanelBody({
  collection,
  id,
  read,
  row,
  viewer,
  locale,
}: {
  collection: ListCollection
  id: number
  read: ReviewedRead<ListCollection>
  /** The document's row when the list shows it: its facts come from there. */
  row: ListRow | null
  viewer: 'owner' | 'admin'
  locale: Locale
}): Promise<React.JSX.Element> {
  const [t, tStudy, tDocument, format] = await Promise.all([
    getTranslations('Portal'),
    getTranslations('Study.filters'),
    getTranslations('Portal.document'),
    getFormatter(),
  ])
  const next = nextAction(read.key, viewer)
  const slug = read.main.slug
  const live = read.main._status === 'published' && Boolean(slug)
  const facts = row ? rowMetaOf(row, viewer, { t, tStudy, format, locale, now: new Date() }) : []
  const actions: ButtonGroupItem[] = [
    {
      id: 'open',
      label: t('lists.panel.open'),
      icon: <FileText size={16} strokeWidth={1.75} aria-hidden />,
      href: localizedLink(documentHref({ collection, id, viewer, waiting: false }), locale),
    },
    ...(live && slug
      ? [
          {
            id: 'preview',
            label: t('lists.panel.preview'),
            icon: <ExternalLink size={16} strokeWidth={1.75} aria-hidden />,
            href: detailPath(collection, slug, locale),
          },
        ]
      : []),
    ...(viewer === 'admin' || ownerMayEdit(read.key)
      ? [
          {
            id: 'edit',
            label: tDocument('edit'),
            icon: <Pencil size={16} strokeWidth={1.75} aria-hidden />,
            href: documentHref({ collection, id, viewer: 'admin', waiting: false }),
          },
        ]
      : []),
  ]
  return (
    <div className={styles.panel}>
      <div className={styles.panelStatus}>
        <div className={styles.badges}>
          {statusBadge(read.key).map((badge) => {
            const Icon = STATUS_ICONS[badge.icon]
            return (
              <Badge
                key={badge.labelKey}
                tone={badge.tone}
                size="sm"
                icon={<Icon size={12} strokeWidth={2} aria-hidden="true" />}
              >
                {t(badge.labelKey)}
              </Badge>
            )
          })}
        </div>
        {next && <p className={styles.next}>{t(next.labelKey)}</p>}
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
            <p className={styles.next}>{t('lists.panel.noDetails')}</p>
          )}
        </TabsContent>
        <TabsContent value="history" className={styles.panelSection}>
          <ReviewMoves rows={read.history} locale={locale} />
        </TabsContent>
      </Tabs>
    </div>
  )
}
