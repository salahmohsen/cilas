import 'server-only'

import type { Payload } from 'payload'

import type { Locale } from '@/i18n/routing'
import type { User } from '@/payload-types'
import { readOwnedDocument } from '@/portal/document/read-owned'

import type { ListCollection } from './groups'
import { underReview } from './item-actions'

/**
 * The document the side panel may show, read as the reader, or null. An item
 * under review never shows there: it opens in the Inbox, also from an old
 * `?open=` link.
 */
export const readPanelDocument = async (
  payload: Payload,
  user: User,
  collection: ListCollection,
  id: number,
  locale: Locale,
) => {
  const read = await readOwnedDocument(payload, user, collection, id, locale)
  return read && !underReview(read.key) ? read : null
}
