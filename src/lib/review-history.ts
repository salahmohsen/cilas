import type { Payload, PayloadRequest } from 'payload'

import type { Locale } from '@/i18n/routing'
import type { Person, User } from '@/payload-types'

import { readableLatestVersion } from './latest-version'
import { inSnapshot } from './read-snapshot'
import { relation, relId } from './relation'
import type { ReviewRequest, ReviewState } from './review'
import type { ReviewedCollection } from './reviewed-fields'
import { REVIEW_EVENT_FIELD } from './reviewed-collections'

export type ReviewHistoryRow = {
  at: string
  from: ReviewState
  to: ReviewState
  request: ReviewRequest | null
  note: string | null
  actorName: string | null
}

export const personNames = async (
  payload: Payload,
  req: PayloadRequest,
  accounts: number[],
  locale: Locale,
) => {
  const { docs } = await payload.find({
    collection: 'users',
    where: { id: { in: accounts } },
    depth: 1,
    select: { person: true },
    populate: { people: { name: true } },
    locale,
    pagination: false,
    overrideAccess: true,
    req,
  })
  return new Map(docs.map(({ id, person }) => [id, relation<Person>(person)?.name ?? null]))
}

/**
 * A document's review events, oldest first, read inside the caller's snapshot
 * and with no access check: the caller has already proved the reader may see
 * the document. Each row names the actor, in `locale`, and carries no account.
 */
export const reviewRowsIn = async (
  payload: Payload,
  req: PayloadRequest,
  collection: ReviewedCollection,
  id: number,
  locale: Locale,
): Promise<ReviewHistoryRow[]> => {
  const { docs: events } = await payload.find({
    collection: 'review-events',
    where: { [REVIEW_EVENT_FIELD[collection]]: { equals: id } },
    sort: ['at', 'id'],
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  const names = await personNames(
    payload,
    req,
    events.flatMap((event) => relId(event.actor) ?? []),
    locale,
  )
  return events.map(({ at, from, to, request, note, actor }) => ({
    at,
    from,
    to,
    request: request ?? null,
    note: note?.trim() || null,
    actorName: names.get(relId(actor) ?? 0) ?? null,
  }))
}

/**
 * A document's review moves, oldest first, for a user who reads its latest
 * version (a current owner or an admin); anyone else gets none. The access
 * check and the rows are read in one snapshot, so an owner change that commits
 * between them cannot show a removed owner a row written after the change.
 */
export const reviewHistoryFor = async (
  payload: Payload,
  collection: ReviewedCollection,
  id: number,
  user: User,
  locale: Locale,
): Promise<ReviewHistoryRow[]> =>
  inSnapshot(payload, async (req) => {
    if (!(await readableLatestVersion(payload, collection, id, user, { req }))) return []
    return reviewRowsIn(payload, req, collection, id, locale)
  })
