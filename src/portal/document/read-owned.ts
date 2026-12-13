import 'server-only'

import type { Payload } from 'payload'

import { adminViewOf, isAdminUser, personOf } from '@/access'
import type { Locale } from '@/i18n/routing'
import { relIds } from '@/lib/relation'
import { OWNER_FIELD } from '@/lib/reviewed-collections'
import type { User } from '@/payload-types'
import { readDocument, type ReviewedRead } from '@/portal/review/read-document'

export type DocumentCollection = 'articles' | 'courses'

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
