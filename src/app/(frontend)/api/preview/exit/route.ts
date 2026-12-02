import { draftMode } from 'next/headers'

import { isOwnOrigin } from '@/lib/origin'

/**
 * Turns draft mode off for this browser. The Inbox's Preview dialog calls it
 * when it closes, so the cookie `/api/preview` set does not follow the reader
 * into their normal tabs. Only this site's own pages may call it, so another
 * site cannot end a preview.
 */
export async function POST(request: Request) {
  if (!isOwnOrigin(request)) return new Response('Wrong origin.', { status: 403 })
  const draft = await draftMode()
  draft.disable()
  return new Response(null, { status: 204 })
}
