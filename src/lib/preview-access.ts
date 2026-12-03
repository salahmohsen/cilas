import { createLocalReq, type Payload, type Where } from 'payload'

import { orAssignedReviewer } from '@/access'
import type { User } from '@/payload-types'

import type { PreviewCollection } from '@/lib/preview-url'
import { REVIEWED } from '@/lib/reviewed-collections'

/**
 * Draft cookies select a version; the reader's access selects the documents:
 * those the reader may edit, and for a reviewed collection also those the
 * reader is an assigned reviewer of (read only: the preview renders, nothing
 * saves). `false`: none.
 */
export const previewWhere = async (
  payload: Payload,
  collection: PreviewCollection,
  user: User | null,
): Promise<Where | false> => {
  if (!user) return false
  const req = await createLocalReq({ user }, payload)
  const update = payload.collections[collection].config.access.update
  if (!update) return false
  const reviewed = REVIEWED.find((entry) => entry.collection === collection)
  const access = await (reviewed ? orAssignedReviewer(reviewed.collection, update) : update)({
    req,
  })
  if (!access) return false
  return access === true ? {} : access
}
