import type { Payload } from 'payload'

import type { ReviewedCollection } from './reviewed-fields'

type Read = Omit<Parameters<Payload['findVersions']>[0], 'collection' | 'where' | 'sort' | 'limit'>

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
    sort: ['-updatedAt', '-id'],
    limit: 1,
    depth: 0,
  })
  return latest
}
