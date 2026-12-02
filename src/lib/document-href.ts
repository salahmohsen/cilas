import { clientEnv } from '@/env.client'
import type { Locale } from '@/i18n/routing'
import { PORTAL_LEGACY_PATH, PORTAL_PATH } from '@/lib/portal-path'

import { reviewPath } from './reviewed-collections'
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
 * The locale-free path to a document for this viewer. An admin goes to To
 * review while the document waits on an admin, and to the admin editor
 * otherwise; an owner reads articles and courses in the portal.
 */
export const documentHref = ({ collection, id, viewer, waiting }: DocumentTarget): string => {
  if (viewer === 'owner' && OWNER_PAGES.has(collection)) return `${PORTAL_PATH}/${collection}/${id}`
  if (viewer === 'admin' && waiting && collection !== 'users') return reviewPath(collection, id)
  return `/admin/collections/${collection}/${id}`
}

/** Every path `documentHref` gives for a reviewed document, whoever the viewer. */
export const documentLinks = (collection: ReviewedCollection, id: number): string[] => [
  ...new Set(
    (['owner', 'admin'] as const).flatMap((viewer) =>
      [true, false].map((waiting) => documentHref({ collection, id, viewer, waiting })),
    ),
  ),
]

export const applicantsHref = (target: { application: number } | { course: number }): string =>
  '/admin/applicants?' +
  ('application' in target ? `application=${target.application}` : `course=${target.course}`)

export const localizedLink = (path: string, locale: Locale): string =>
  new RegExp(`^(?:${PORTAL_PATH}|${PORTAL_LEGACY_PATH})(?:[/?#]|$)`).test(path)
    ? `/${locale}${path}`
    : path

export const absoluteLink = (path: string, locale: Locale): string =>
  `${clientEnv.NEXT_PUBLIC_SERVER_URL.replace(/\/+$/, '')}${localizedLink(path, locale)}`

/** The admin page that creates a document. */
export const adminCreateHref = (collection: ReviewedCollection): string =>
  `/admin/collections/${collection}/create`
