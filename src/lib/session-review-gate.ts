import { isAdminUser } from '@/access'
import type { Reader } from '@/lib/reader'

/** For an admin only, and only where `PORTAL_SESSION_REVIEW_PREVIEW` is "1". */
export const mayPreviewSessionReview = (reader: Reader, flag: string | undefined) =>
  flag === '1' && reader !== null && isAdminUser(reader)
