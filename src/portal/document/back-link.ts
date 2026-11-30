import { recordIdOf } from '@/lib/record-id'
import { REVIEWED } from '@/lib/reviewed-collections'
import type { ReviewedCollection } from '@/lib/reviewed-fields'

const COLLECTIONS: readonly string[] = REVIEWED.map(({ collection }) => collection)

/**
 * The To review row a document page came from, read from its `from` search
 * parameter (`review:{collection}:{id}`): only a reviewed collection and a
 * positive integer id, only for an admin. Anything else is null, so the back
 * link is never a free URL.
 */
export const backLinkFor = (
  from: string | string[] | undefined,
  viewer: 'owner' | 'admin',
): { collection: ReviewedCollection; id: number } | null => {
  if (viewer !== 'admin' || typeof from !== 'string') return null
  const [scope, collection, id, ...rest] = from.split(':')
  if (scope !== 'review' || rest.length > 0 || !collection || !COLLECTIONS.includes(collection)) {
    return null
  }
  const docId = id ? recordIdOf(id) : null
  if (docId === null) return null
  return { collection: collection as ReviewedCollection, id: docId }
}
