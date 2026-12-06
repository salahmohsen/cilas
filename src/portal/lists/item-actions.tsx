import { ExternalLink, FileText, Inbox, Pencil } from 'lucide-react'

import type { ButtonGroupItem } from '@/components/arc/button-group/button-group'
import type { Locale } from '@/i18n/routing'
import { documentHref, localizedLink } from '@/lib/document-href'
import { detailPath } from '@/lib/paths'
import { inboxPath } from '@/lib/reviewed-collections'
import { waitsOn, type StatusKey } from '@/lib/review-status'
import { ownerMayEdit } from '@/portal/document/owner-buttons'

import type { ListCollection } from './groups'
import type { PortalTranslator } from './list-row'

/** An item whose review is open: it opens in the Inbox, for its owner and for an admin alike. */
export const underReview = (key: StatusKey) => waitsOn(key) === 'admin'

/** Where pressing an item goes when it does not open the side panel: the Inbox, for an item under review. */
export const inboxHrefOf = (collection: ListCollection, id: number, locale: Locale) =>
  localizedLink(inboxPath(collection, id), locale)

/**
 * The buttons of an item, the same on its card and in its side panel: Review
 * (the Inbox) for an item under review, else Open (its portal page); Preview
 * when it is live and `slug` is known; Edit (the dashboard) when the reader
 * may change it.
 */
export const itemActionsOf = ({
  collection,
  id,
  key,
  viewer,
  slug = null,
  t,
  tEdit,
  locale,
}: {
  collection: ListCollection
  id: number
  key: StatusKey
  viewer: 'owner' | 'admin'
  /** The live page's slug; Preview shows only with it. */
  slug?: string | null
  t: PortalTranslator
  /** The word for Edit (`Portal.document.edit`). */
  tEdit: string
  locale: Locale
}): ButtonGroupItem[] => [
  underReview(key)
    ? {
        id: 'review',
        label: t('lists.actions.review'),
        icon: <Inbox size={16} strokeWidth={1.75} aria-hidden />,
        href: inboxHrefOf(collection, id, locale),
      }
    : {
        id: 'open',
        label: t('lists.panel.open'),
        icon: <FileText size={16} strokeWidth={1.75} aria-hidden />,
        href: localizedLink(documentHref({ collection, id, viewer, waiting: false }), locale),
      },
  ...(slug
    ? [
        {
          id: 'preview',
          label: t('lists.panel.preview'),
          icon: <ExternalLink size={16} strokeWidth={1.75} aria-hidden />,
          href: detailPath(collection, slug, locale),
        },
      ]
    : []),
  ...(viewer === 'admin' || ownerMayEdit(key)
    ? [
        {
          id: 'edit',
          label: tEdit,
          icon: <Pencil size={16} strokeWidth={1.75} aria-hidden />,
          href: documentHref({ collection, id, viewer: 'admin', waiting: false }),
        },
      ]
    : []),
]
