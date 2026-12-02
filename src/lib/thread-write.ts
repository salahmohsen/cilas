import type { PayloadRequest } from 'payload'

import { REVIEW_EVENT_FIELD } from './reviewed-collections'
import type { ReviewedCollection } from './reviewed-fields'
import {
  startedLive,
  threadStatusOf,
  threadWriteOf,
  type Move,
  type StateEvent,
  type ThreadStatus,
} from './thread-state'

/** The column of `thread-events` and `thread-reads` that names a reviewed document: the same as in `review-events`. */
export const THREAD_FIELD = REVIEW_EVENT_FIELD

/**
 * Writes the thread event of a review move, in the request's transaction, next
 * to the `review-events` row it mirrors. The side comes from the move. Only
 * server code calls this: over REST nobody creates a thread event.
 */
export const writeThreadEvent = async (
  req: PayloadRequest,
  {
    collection,
    id,
    move,
    version,
    actor,
    at,
  }: {
    collection: ReviewedCollection
    id: number
    move: Move
    version: number | null
    actor: number | null
    at: string
  },
) => {
  const write = threadWriteOf(move)
  await req.payload.create({
    collection: 'thread-events',
    data: {
      [THREAD_FIELD[collection]]: id,
      at,
      actor,
      version,
      side: write.side,
      kind: write.kind,
      ...(write.kind === 'message' ? { body: write.body } : {}),
      ...(write.kind === 'change' ? { source: write.source } : {}),
      ...(write.kind === 'status'
        ? { status: write.status, tier: write.tier, note: write.note }
        : {}),
    },
    depth: 0,
    overrideAccess: true,
    req,
  })
}

/** The status a document's events give, or null when it has no thread. */
export const threadStatusFor = async (
  req: PayloadRequest,
  collection: ReviewedCollection,
  id: number,
): Promise<ThreadStatus | null> => {
  const field = THREAD_FIELD[collection]
  const read = { depth: 0, pagination: false, overrideAccess: true, req } as const
  const { docs } = await req.payload.find({
    ...read,
    collection: 'thread-events',
    where: { [field]: { equals: id } },
    sort: ['at', 'id'],
    select: { kind: true, source: true, status: true, tier: true },
  })
  if (docs.length === 0) return null
  const {
    docs: [first],
  } = await req.payload.find({
    ...read,
    collection: 'review-events',
    where: { [field]: { equals: id } },
    sort: ['at', 'id'],
    limit: 1,
    select: { from: true },
  })
  return threadStatusOf({
    events: docs as unknown as StateEvent[],
    liveAtStart: startedLive(first?.from),
    liveTierAtStart: null,
  })
}

/** The status on the document row itself (a draft copy may hold an older one). */
export const storedThreadStatus = async (
  req: PayloadRequest,
  collection: ReviewedCollection,
  id: number | string,
): Promise<ThreadStatus | null> => {
  const stored = await req.payload.db.findOne<{ id: number; thread_status?: ThreadStatus | null }>({
    collection,
    where: { id: { equals: id } },
    req,
  })
  return stored?.thread_status ?? null
}

/**
 * Stores `thread_status` on the document row. This is the one writer of that
 * field. It writes through the database adapter, so no version is made, no
 * review hook runs again and the review endpoint's stale check (the latest
 * version's time) does not move.
 */
export const syncThreadStatus = async (
  req: PayloadRequest,
  collection: ReviewedCollection,
  id: number,
) => {
  const status = await threadStatusFor(req, collection, id)
  if ((await storedThreadStatus(req, collection, id)) === status) return
  await req.payload.db.updateOne({
    collection,
    id,
    data: { thread_status: status },
    returning: false,
    req,
  })
}
