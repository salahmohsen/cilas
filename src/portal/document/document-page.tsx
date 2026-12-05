import config from '@payload-config'
import { ExternalLink, Pencil } from 'lucide-react'
import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { notFound, redirect } from 'next/navigation'
import { getPayload, type Payload } from 'payload'
import { cache } from 'react'
import { PORTAL_PATH } from '@/lib/portal-path'

import { adminViewOf, isAdminUser, personOf } from '@/access'
import buttonStyles from '@/components/arc/button/button.module.css'
import type { Locale } from '@/i18n/routing'
import { documentHref, localizedLink } from '@/lib/document-href'
import { inboxPath } from '@/lib/reviewed-collections'
import { detailPath } from '@/lib/paths'
import { currentReader } from '@/lib/reader'
import { recordIdOf } from '@/lib/record-id'
import { relIds } from '@/lib/relation'
import { OWNER_FIELD } from '@/lib/reviewed-collections'
import { PortalPageHeader } from '@/portal/lists/page-header'
import { BackToInbox } from '@/portal/document/back-to-inbox'
import headerStyles from '@/portal/lists/page-header.module.css'
import { DocumentBody } from '@/portal/review/document-body'
import { readDocument, type ReviewedRead } from '@/portal/review/read-document'
import { ReviewBanner } from '@/portal/review/review-banner'
import { ReviewHistory } from '@/portal/review/review-history'
import type { User } from '@/payload-types'

import { backLinkFor } from './back-link'
import { ownerMoveAction } from './owner-actions'
import { OwnerActionsBar } from './owner-actions-bar'
import { ownerMayEdit } from './owner-buttons'

export type DocumentCollection = 'articles' | 'courses'

const linkButton = `${buttonStyles.button} ${buttonStyles.secondary} ${buttonStyles.sm}`

/**
 * The copy a read-only page draws: the latest one. It holds the newest text of
 * a draft, a submission and a live document with edits alike (and equals the
 * live row when nothing waits), and the version access is what lets only
 * owners and admins read it. This is the one place that picks it.
 */
const shownCopy = <C extends DocumentCollection>(read: ReviewedRead<C>) => read.latest

/**
 * The document as this reader may see it in the portal, or null: an owner
 * (or an admin) of an article, a fellow or an admin for a course. An assigned
 * reviewer may read the latest copy too, but in the Inbox only: the portal
 * page and the list panel are the owner's.
 */
export const readOwnedDocument = async <C extends DocumentCollection>(
  payload: Payload,
  user: User,
  collection: C,
  id: number,
  locale: Locale,
): Promise<ReviewedRead<C> | null> => {
  if (collection === 'courses') {
    const view = adminViewOf(user)
    if (view !== 'fellow' && view !== 'admin') return null
  }
  const read = await readDocument(payload, user, { collection, id }, locale)
  const person = personOf(user)
  const owns =
    read &&
    person !== null &&
    relIds((read.latest as unknown as Record<string, unknown>)[OWNER_FIELD[collection]]).includes(
      person,
    )
  return isAdminUser(user) || owns ? read : null
}

/** The document for a request, read once for the metadata and the page. */
const load = cache(async (collection: DocumentCollection, rawId: string, locale: Locale) => {
  const id = recordIdOf(rawId)
  const user = await currentReader()
  if (id === null || !user) return { user, id: null, read: null }
  const payload = await getPayload({ config })
  return { user, id, read: await readOwnedDocument(payload, user, collection, id, locale) }
})

/** The page title: the document's name, then the site. Nothing when the reader may not open it. */
export const documentMetadata = async (
  collection: DocumentCollection,
  rawId: string,
  locale: Locale,
): Promise<Metadata> => {
  const { read } = await load(collection, rawId, locale)
  if (!read) return {}
  const t = await getTranslations('Portal.document')
  const title = shownCopy(read).title || t('untitled')
  return { title: t('metaTitle', { title }), robots: { index: false } }
}

/**
 * The read-only page of an article or a course: its status banner, the review
 * history, the owner's moves (owners only), and the document. A reader who may
 * not open it, and an id that is no document, get not found.
 */
export async function DocumentPage({
  collection,
  id: rawId,
  locale,
  from,
}: {
  collection: DocumentCollection
  id: string
  locale: Locale
  from: string | string[] | undefined
}): Promise<React.JSX.Element> {
  const { user, id, read } = await load(collection, rawId, locale)
  if (!user) {
    const path = `/${locale}${PORTAL_PATH}/${collection}/${rawId}`
    redirect(`/${locale}/login?next=${encodeURIComponent(path)}`)
  }
  if (id === null || !read) notFound()
  const viewer = isAdminUser(user) ? 'admin' : 'owner'
  const t = await getTranslations('Portal.document')
  const rows = read.history
  const doc = shownCopy(read)
  const back = backLinkFor(from, viewer)
  const slug = read.main.slug
  const live = read.main._status === 'published' && Boolean(slug)
  const mayEdit = viewer === 'admin' || ownerMayEdit(read.key)
  const editHref = documentHref({ collection, id, viewer: 'admin', waiting: false })
  const section = {
    label: t(collection === 'articles' ? 'articles' : 'courses'),
    href: `/${locale}${PORTAL_PATH}/${collection}`,
  }
  return (
    <>
      <PortalPageHeader
        title={doc.title || t('untitled')}
        crumbs={[section]}
        share
        actions={
          <>
            {back && (
              <BackToInbox
                href={localizedLink(inboxPath(back.collection, back.id), locale)}
                label={t('backToInbox')}
              />
            )}
            {live && slug && (
              <a
                href={detailPath(collection, slug, locale)}
                className={`${linkButton} ${headerStyles.action}`}
              >
                <ExternalLink size={16} strokeWidth={1.75} aria-hidden="true" />
                <span className={headerStyles.actionLabel}>{t('viewOnSite')}</span>
              </a>
            )}
          </>
        }
        primary={
          mayEdit
            ? {
                label: t('edit'),
                href: editHref,
                icon: <Pencil size={16} strokeWidth={1.75} aria-hidden="true" />,
              }
            : undefined
        }
      />
      <ReviewBanner statusKey={read.key} viewer={viewer} latestNote={rows.at(-1)?.note ?? null} />
      {viewer === 'owner' && (
        <OwnerActionsBar
          collection={collection}
          id={id}
          statusKey={read.key}
          act={ownerMoveAction}
        />
      )}
      <ReviewHistory rows={rows} open={viewer === 'admin'} locale={locale} />
      <DocumentBody collection={collection} doc={doc} sessions={read.sessions} user={user} />
    </>
  )
}
