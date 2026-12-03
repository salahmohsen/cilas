import type { PayloadRequest } from 'payload'

import { copyById, latestCopies, ownerSendParts, partsBetween } from './change-diff'
import { ACTIVE_REVIEWER } from './document-owners'
import { relId } from './relation'
import { REVIEW_EVENT_FIELD } from './reviewed-collections'
import type { ReviewedCollection } from './reviewed-fields'
import {
  isOpenStatus,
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
    resend = false,
  }: {
    collection: ReviewedCollection
    id: number
    move: Move
    version: number | null
    actor: number | null
    at: string
    /** A new version sent while the document is already submitted. */
    resend?: boolean
  },
) => {
  const write = threadWriteOf(move)
  // The owner's send carries what it changed, found once, now.
  const parts =
    write.kind === 'change' && write.source === 'owner-send'
      ? await ownerSendParts(req, collection, id, { resend })
      : null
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
      ...(write.kind === 'change' ? { source: write.source, ...(parts ? { parts } : {}) } : {}),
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
    select: { kind: true, source: true, status: true, tier: true, visibility: true },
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
 *
 * A thread that closes ends the round of its reviewers: each active row keeps
 * the closing event (the newest), so a former reviewer reads the thread up to
 * it and nothing more of the document, its later drafts or a later round. The
 * closing event goes live before this runs, so it still reaches them.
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
  if (isOpenStatus(status)) return
  const field = THREAD_FIELD[collection]
  const {
    docs: [closing],
  } = await req.payload.find({
    collection: 'thread-events',
    where: { [field]: { equals: id } },
    sort: ['-at', '-id'],
    limit: 1,
    select: { at: true },
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  if (!closing) return
  await req.payload.update({
    collection: 'thread-reviewers',
    where: { and: [{ [field]: { equals: id } }, ACTIVE_REVIEWER] },
    data: { ended_at: closing.at, ended_event_id: closing.id },
    depth: 0,
    overrideAccess: true,
    req,
  })
}

/** A save by the same admin within this time updates their `dashboard-edit` event. */
export const DASHBOARD_EDIT_WINDOW_MS = 10 * 60 * 1000

/**
 * Writes an admin's manual dashboard save as one `dashboard-edit` event, in
 * the request's transaction. Its parts are the save's copy against the copy
 * before it; `payload_version` keeps that earlier copy. A later save by the
 * same admin, with no other event after theirs and within the window, updates
 * the event: its parts are then the new copy against that same earlier copy,
 * so a field changed twice shows one change. A save that changes nothing a
 * part shows writes nothing.
 */
export const writeDashboardEdit = async (
  req: PayloadRequest,
  {
    collection,
    id,
    actor,
    at,
  }: { collection: ReviewedCollection; id: number; actor: number; at: string },
) => {
  // An autosave copy is no baseline: it already holds what this save keeps. Autosave updates
  // its own copy in place, so between two manual copies there is at most one.
  const [current, ...older] = await latestCopies(req, collection, id, 3)
  const previous = older.find((copy) => !copy.autosave)
  if (!current || !previous) return
  const {
    docs: [last],
  } = await req.payload.find({
    collection: 'thread-events',
    where: { [THREAD_FIELD[collection]]: { equals: id } },
    sort: ['-at', '-id'],
    limit: 1,
    depth: 0,
    overrideAccess: true,
    req,
  })
  const base =
    last?.kind === 'change' &&
    last.source === 'dashboard-edit' &&
    relId(last.actor) === actor &&
    last.payload_version != null &&
    Date.parse(at) - Date.parse(last.at) <= DASHBOARD_EDIT_WINDOW_MS
      ? await copyById(req, collection, id, last.payload_version)
      : null
  if (last && base) {
    const parts = await partsBetween(req, collection, base.doc, current.doc)
    await req.payload.update({
      collection: 'thread-events',
      id: last.id,
      data: { parts, at },
      depth: 0,
      overrideAccess: true,
      req,
    })
    return
  }
  const parts = await partsBetween(req, collection, previous.doc, current.doc)
  if (parts.length === 0) return
  await req.payload.create({
    collection: 'thread-events',
    data: {
      [THREAD_FIELD[collection]]: id,
      at,
      actor,
      side: 'admin',
      kind: 'change',
      source: 'dashboard-edit',
      parts,
      payload_version: previous.versionId,
    },
    depth: 0,
    overrideAccess: true,
    req,
  })
}
