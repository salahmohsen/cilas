import { draftMode } from 'next/headers'

/**
 * Turns draft mode off for this browser. The Inbox's Preview dialog calls it
 * when it closes, so the cookie `/api/preview` set does not follow the reader
 * into their normal tabs. Turning it off is always safe, so anyone may call it.
 */
export async function POST() {
  const draft = await draftMode()
  draft.disable()
  return new Response(null, { status: 204 })
}
