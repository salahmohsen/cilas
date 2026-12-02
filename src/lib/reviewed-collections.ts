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

/** The To review pane route of a document, without the locale. The one place its shape is written. */
export const reviewPath = (collection: ReviewedCollection, id: number) =>
  `${PORTAL_PATH}/review/${collection}/${id}`
