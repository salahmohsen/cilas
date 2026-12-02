import { clientEnv } from '@/env.client'
import type { Locale } from '@/i18n/routing'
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

export const applicantsHref = (target: { application: number } | { course: number }): string =>
  '/admin/applicants?' +
  ('application' in target ? `application=${target.application}` : `course=${target.course}`)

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

export const absoluteLink = (path: string, locale: Locale): string =>
  `${clientEnv.NEXT_PUBLIC_SERVER_URL.replace(/\/+$/, '')}${localizedLink(path, locale)}`

/** The admin page that creates a document. */
export const adminCreateHref = (collection: ReviewedCollection): string =>
  `/admin/collections/${collection}/create`
