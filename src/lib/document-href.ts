import { clientEnv } from '@/env.client'
import type { Locale } from '@/i18n/routing'
import { REVIEW_KINDS } from '@/lib/notification-kinds'
import { PORTAL_LEGACY_PATH, PORTAL_PATH } from '@/lib/portal-path'

import { inboxPath } from './reviewed-collections'
import type { ReviewedCollection } from './reviewed-fields'

export type DocumentTarget = {
  collection: ReviewedCollection | 'users'
  id: number
  viewer: 'owner' | 'admin'
  waiting: boolean
}

/** The portal pages an owner reads a document on; a publication keeps the admin editor. */
const OWNER_PAGES = new Set<DocumentTarget['collection']>(['articles', 'courses'])

/**
 * The locale-free path to a document for this viewer. An admin goes to the
 * document's Inbox thread while it waits on an admin, and to the admin editor
 * otherwise; an owner reads articles and courses in the portal.
 */
export const documentHref = ({ collection, id, viewer, waiting }: DocumentTarget): string => {
  if (viewer === 'owner' && OWNER_PAGES.has(collection)) return `${PORTAL_PATH}/${collection}/${id}`
  if (viewer === 'admin' && waiting && collection !== 'users') return inboxPath(collection, id)
  return `/admin/collections/${collection}/${id}`
}

/**
 * Every path a stored link to a reviewed document may hold, whoever the viewer:
 * those `documentHref` gives now, the To review page that older notifications
 * hold, and each portal path under its old root.
 */
export const documentLinks = (collection: ReviewedCollection, id: number): string[] => {
  const current = (['owner', 'admin'] as const).flatMap((viewer) =>
    [true, false].map((waiting) => documentHref({ collection, id, viewer, waiting })),
  )
  const stored = [...current, `${PORTAL_PATH}/review/${collection}/${id}`]
  return [
    ...new Set(
      stored.flatMap((link) =>
        link.startsWith(PORTAL_PATH)
          ? [link, link.replace(PORTAL_PATH, PORTAL_LEGACY_PATH)]
          : [link],
      ),
    ),
  ]
}

/**
 * Where applicants are reviewed: one portal page for course and programme applications.
 * `choice` is the `Subject.key` of the card the panel opens on.
 */
export const applicantsHref = (
  target: { application: number; choice?: string | null } | { course: number },
): string =>
  `${PORTAL_PATH}/applicants?` +
  new URLSearchParams(
    'application' in target
      ? {
          application: String(target.application),
          ...(target.choice ? { choice: target.choice } : {}),
        }
      : { course: String(target.course) },
  )

const site = new URL(clientEnv.NEXT_PUBLIC_SERVER_URL)

/** A stored link a page may open: a path or a URL of this site, else null. */
export const notificationHref = (link: string | null | undefined): string | null => {
  const href = link?.trim()
  if (!href) return null
  const path = /^\/(?![/\\\t\r\n])/.test(href)
  try {
    const url = new URL(href, path ? site : undefined)
    const web = url.protocol === 'http:' || url.protocol === 'https:'
    if (!web || url.origin !== site.origin) return null
    return path ? href : url.href
  } catch {
    return null
  }
}

export const localizedLink = (path: string, locale: Locale): string =>
  new RegExp(`^(?:${PORTAL_PATH}|${PORTAL_LEGACY_PATH})(?:[/?#]|$)`).test(path)
    ? `/${locale}${path}`
    : path

/** A stored path of one reviewed document: its editor, its portal page or the old To review page. */
const REVIEWED_DOCUMENT = new RegExp(
  `^(?:/admin/collections|(?:${PORTAL_PATH}|${PORTAL_LEGACY_PATH})(?:/review)?)/(articles|courses|publications)/(\\d+)/?$`,
)

const LEGACY_ROOT = new RegExp(`^${PORTAL_LEGACY_PATH}(?=[/?#]|$)`)

/**
 * Where a notification opens for a reader of `locale`, or null when it opens
 * nothing (no link, or one that leaves the site). Every bell, list and toast
 * takes its link here. A review notification opens the document's Inbox
 * thread, whatever older document or review path its row holds. A portal path
 * under its old root moves to the present one, in the reader's language.
 */
export const resolveNotificationLink = (
  { kind, link }: { kind: string; link?: string | null },
  locale: Locale,
): string | null => {
  const href = notificationHref(link)
  if (!href) return null
  const url = new URL(href, site)
  const [, collection, id] = REVIEWED_DOCUMENT.exec(url.pathname) ?? []
  if (collection && REVIEW_KINDS.has(kind)) {
    return localizedLink(inboxPath(collection as ReviewedCollection, Number(id)), locale)
  }
  // The admin applicants page is gone: a stored link to it opens the portal page.
  if (url.pathname === '/admin/applicants')
    return localizedLink(`${PORTAL_PATH}/applicants${url.search}`, locale)
  const path = `${url.pathname}${url.search}${url.hash}`
  const resolved = localizedLink(path.replace(LEGACY_ROOT, PORTAL_PATH), locale)
  return resolved === path ? href : resolved
}

export const absoluteLink = (path: string, locale: Locale): string =>
  `${clientEnv.NEXT_PUBLIC_SERVER_URL.replace(/\/+$/, '')}${localizedLink(path, locale)}`

/** The admin page that creates a document. */
export const adminCreateHref = (collection: ReviewedCollection): string =>
  `/admin/collections/${collection}/create`
