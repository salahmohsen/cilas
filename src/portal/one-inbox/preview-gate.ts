import { notFound } from 'next/navigation'

import { isAdminUser } from '@/access'
import type { Reader } from '@/lib/reader'

/** The Inbox preview is for an admin, and only where `PORTAL_INBOX_NEXT` is "1". */
export const mayPreviewInboxNext = (reader: Reader, flag: string | undefined) =>
  flag === '1' && reader !== null && isAdminUser(reader)

/** Anyone else gets not found, so the route does not say that it exists. */
export function requireInboxNextPreview(
  reader: Reader,
  flag: string | undefined,
): asserts reader is NonNullable<Reader> {
  if (!mayPreviewInboxNext(reader, flag)) notFound()
}
