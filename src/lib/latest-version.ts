import { Forbidden, type Payload, type PayloadRequest } from 'payload'

import type { Locale } from '@/i18n/routing'
import type { User } from '@/payload-types'

import type { ReviewedCollection } from './reviewed-fields'

type Read = Omit<Parameters<Payload['findVersions']>[0], 'collection' | 'where' | 'sort' | 'limit'>

/**
 * The order that picks the current copy among the versions of a document: newest
 * time, and on a tie the highest id. Every read of "the latest copy" sorts by it.
 */
export const LATEST_VERSION_SORT = ['-updatedAt', '-id']

/**
 * The current copy of a reviewed document. Two version rows can both be flagged
 * latest when their timestamps tie, so the one with the highest id wins. `read`
 * is a gated read (`user`, `overrideAccess: false`) or `overrideAccess: true`.
 */
export const latestVersionOf = async (
  payload: Payload,
  collection: ReviewedCollection,
  id: number,
  read: Read,
) => {
  const {
    docs: [latest],
  } = await payload.findVersions({
    ...read,
    collection,
    where: { parent: { equals: id }, latest: { equals: true } },
    sort: LATEST_VERSION_SORT,
    limit: 1,
    depth: 0,
  })
  return latest
}

/**
 * The current copy of a reviewed document when `user` may read it, else null:
 * the one rule for who sees a document's latest copy (a current owner or an
 * admin). The copy is picked first, with no access check, and only that copy
 * is checked against the user. Without `latest`, an old version would still
 * list a removed author, and of two tied copies the older must not grant
 * access. Pass the `req` of a snapshot (`inSnapshot`) so the pick and the
 * check see one state.
 */
export const readableLatestVersion = async (
  payload: Payload,
  collection: ReviewedCollection,
  id: number,
  user: User,
  read: { req: PayloadRequest; depth?: number; locale?: Locale | 'all'; fallbackLocale?: Locale },
) => {
  const latest = await latestVersionOf(payload, collection, id, {
    req: read.req,
    overrideAccess: true,
  })
  if (!latest) return null
  try {
    const { docs } = await payload.findVersions({
      ...read,
      collection,
      where: { id: { equals: latest.id } },
      limit: 1,
      depth: read.depth ?? 0,
      user,
      overrideAccess: false,
    })
    return docs[0] ?? null
  } catch (error) {
    // WARNING: `readVersions` that returns false, as for an account with no person, throws.
    if (error instanceof Forbidden) return null
    throw error
  }
}
