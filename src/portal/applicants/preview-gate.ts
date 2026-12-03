import { notFound } from 'next/navigation'

import { isAdminUser } from '@/access'
import type { Reader } from '@/lib/reader'

/** The Applicants preview is for an admin, and only where `PORTAL_APPLICANTS_NEXT` is "1". */
export const mayPreviewApplicantsNext = (reader: Reader, flag: string | undefined) =>
  flag === '1' && reader !== null && isAdminUser(reader)

/** Anyone else gets not found, so the route does not say that it exists. */
export function requireApplicantsNextPreview(
  reader: Reader,
  flag: string | undefined,
): asserts reader is NonNullable<Reader> {
  if (!mayPreviewApplicantsNext(reader, flag)) notFound()
}
