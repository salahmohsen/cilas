import config from '@payload-config'
import { getPayload } from 'payload'
import * as z from 'zod'

import { localeOf } from '@/i18n/routing'
import { currentReader } from '@/lib/reader'
import { REVIEWED } from '@/lib/reviewed-collections'
import { threadSince } from '@/portal/one-inbox/catch-up'

export const dynamic = 'force-dynamic'

const headers = { 'Cache-Control': 'private, no-store' }

const query = z.object({
  collection: z.enum(REVIEWED.map((entry) => entry.collection)),
  id: z.coerce.number().int().positive(),
  at: z.iso.datetime({ offset: true }).optional(),
  after: z.coerce.number().int().positive().optional(),
  locale: z.string().optional(),
})

/**
 * `GET /api/portal/thread-since?collection=articles&id=3&at=…&after=…`: the
 * events of one thread after the newest one the tab holds (`threadSince`).
 */
export async function GET(request: Request) {
  const user = await currentReader()
  if (!user) return new Response('Sign in first.', { status: 401, headers })
  const parsed = query.safeParse(Object.fromEntries(new URL(request.url).searchParams))
  if (!parsed.success) return new Response('Bad request.', { status: 400, headers })
  const { collection, id, at, after, locale } = parsed.data
  const events = await threadSince({
    payload: await getPayload({ config }),
    user,
    locale: localeOf(locale ?? ''),
    collection,
    id,
    after: at && after ? { at, id: after } : null,
  })
  if (events === 'refused') return new Response('Not allowed.', { status: 403, headers })
  return Response.json({ events }, { headers })
}
