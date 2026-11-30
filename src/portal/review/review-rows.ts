import type { Payload } from 'payload'

import { isAdminUser } from '@/access'
import type { Locale } from '@/i18n/routing'
import { adminQueue, adminReviewRows, type AdminReviewRow } from '@/lib/review-queue'
import type { User } from '@/payload-types'

export type { AdminReviewRow }

/**
 * The To review list: what waits on an admin, oldest first, the same rows as
 * `getReviewQueue`. It reads with `overrideAccess: true`, so it throws for a
 * reader who is not an admin; a route returns not found before it calls this.
 */
export const reviewRows = async (
  payload: Payload,
  user: User,
  locale: Locale,
): Promise<AdminReviewRow[]> => {
  if (!isAdminUser(user)) throw new Error('To review is for admins')
  return adminReviewRows(payload, await adminQueue(payload), locale)
}
