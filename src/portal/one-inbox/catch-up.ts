import 'server-only'

import { createLocalReq, type Payload, type Where } from 'payload'

import { mayOpenThread } from '@/access'
import type { Locale } from '@/i18n/routing'
import { relIds } from '@/lib/relation'
import { personNames } from '@/lib/review-history'
import { REVIEWED } from '@/lib/reviewed-collections'
import type { ReviewedCollection } from '@/lib/reviewed-fields'
import type { User } from '@/payload-types'

import { eventOf, VIEWER_ACTOR_ID, type EventRow } from './payload-source'
import type { ThreadEvent } from './types'

/** The newest event a tab holds of a thread: the catch-up reads what came after it. */
export type Cursor = { at: string; id: number }

/**
 * The events of one thread after `after`, for a tab that missed some: after a
 * reconnect, a `resync`, the tab coming back, or a live event too big to carry.
 * The same rule as the thread's other reads and writes (`mayOpenThread`, then
 * the `thread-events` read rule). A dashboard edit that changed after the
 * cursor comes again, with its new time. An owner's send has no number here:
 * the tab counts it among the events it holds.
 */
export const threadSince = async ({
  payload,
  user,
  locale,
  collection,
  id,
  after,
}: {
  payload: Payload
  user: User
  locale: Locale
  collection: ReviewedCollection
  id: number
  after: Cursor | null
}): Promise<ThreadEvent[] | 'refused'> => {
  const entry = REVIEWED.find((candidate) => candidate.collection === collection)!
  const req = await createLocalReq({ user }, payload)
  if (!(await mayOpenThread(req, { collection, kind: entry.kind, id }))) return 'refused'
  const where: Where = {
    and: [
      { [entry.kind]: { equals: id } },
      ...(after
        ? [
            {
              or: [
                { at: { greater_than: after.at } },
                { and: [{ at: { equals: after.at } }, { id: { greater_than: after.id } }] },
              ],
            },
          ]
        : []),
    ],
  }
  const { docs } = (await payload.find({
    collection: 'thread-events',
    where,
    sort: ['at', 'id'],
    depth: 0,
    pagination: false,
    user,
    overrideAccess: false,
    req,
  })) as unknown as { docs: EventRow[] }
  const accounts = [...new Set(docs.flatMap((row) => relIds(row.actor)))]
  const names = accounts.length > 0 ? await personNames(payload, req, accounts, locale) : new Map()
  return docs.map((row) => {
    const account = relIds(row.actor)[0]
    const actor = {
      id:
        account === undefined
          ? 'system'
          : account === user.id
            ? VIEWER_ACTOR_ID
            : `other-${accounts.indexOf(account)}`,
      name: (account === undefined ? null : names.get(account)) ?? '',
      side: row.side,
    }
    return eventOf(row, actor, 0)
  })
}
