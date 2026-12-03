import type { ReviewedCollection } from './reviewed-fields'
import { PORTAL_PATH } from '@/lib/portal-path'

export const REVIEWED = [
  { kind: 'article', collection: 'articles', owners: 'authors', roles: ['fellow', 'student'] },
  { kind: 'course', collection: 'courses', owners: 'fellows', roles: ['fellow'] },
  {
    kind: 'publication',
    collection: 'publications',
    owners: 'editors',
    roles: ['fellow', 'student'],
  },
] as const

/**
 * The column of `review-events` that names a reviewed document: one foreign
 * key per collection, so the database deletes a document's history with it.
 */
export const REVIEW_EVENT_FIELD = Object.fromEntries(
  REVIEWED.map(({ collection, kind }) => [collection, kind]),
) as { [R in (typeof REVIEWED)[number] as R['collection']]: R['kind'] }

export const isReviewedCollection = (value: string): value is ReviewedCollection =>
  REVIEWED.some(({ collection }) => collection === value)

/**
 * The field of each reviewed collection that lists who owns a document. The one
 * place a collection's owner field is named: every other mention reads it here.
 */
export const OWNER_FIELD = Object.fromEntries(
  REVIEWED.map(({ collection, owners }) => [collection, owners]),
) as { [R in (typeof REVIEWED)[number] as R['collection']]: R['owners'] }

export type OwnerField = (typeof OWNER_FIELD)[ReviewedCollection]

/** The Inbox, without the locale. */
export const INBOX_PATH = `${PORTAL_PATH}/inbox`

/** How the URL names one reviewed item: `?item=<collection>:<id>`. */
const itemRef = (collection: ReviewedCollection, id: number) => `${collection}:${id}`

/** The key of one reviewed item: its Inbox row, its thread and its pending decision. */
export const reviewKey = (collection: ReviewedCollection, id: number) =>
  `review:${itemRef(collection, id)}`

/** The `?item=` value of a thread's row key; null for a row that is no thread. */
export const itemParamOf = (key: string): string | null =>
  key.startsWith('review:') ? key.slice('review:'.length) : null

/** The Inbox with this item open, without the locale. The one place the shape is written. */
export const inboxPath = (collection: ReviewedCollection, id: number) =>
  `${INBOX_PATH}?item=${itemRef(collection, id)}`

/** `inboxPath` for parts read from a URL: the plain Inbox when they name no item. */
export const inboxLinkOf = (collection: string, id: string): string => {
  const key = itemKeyOf(`${collection}:${id}`)
  return key ? `${INBOX_PATH}?item=${itemParamOf(key)}` : INBOX_PATH
}

/** The row key that an `?item=` value names, or null when it names no reviewed item. */
export const itemKeyOf = (param: string | string[] | null | undefined): string | null => {
  const value = Array.isArray(param) ? param[0] : param
  const [, collection, id] = /^([a-z]+):([1-9]\d{0,9})$/.exec(value ?? '') ?? []
  return collection && isReviewedCollection(collection) ? reviewKey(collection, Number(id)) : null
}
