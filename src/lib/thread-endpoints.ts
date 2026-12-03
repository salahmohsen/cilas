import type { Endpoint, PayloadRequest } from 'payload'
import * as z from 'zod'

import { readsThreadOf, threadPartOf } from '@/access'

import { threadDocumentOf, type ThreadDocument } from './document-owners'
import { inTransaction } from './in-transaction'
import { MESSAGE_MAX_LENGTH } from './message-length'
import { isOwnOrigin } from './origin'
import { relId } from './relation'
import { requireRowLock } from './row-lock'
import { THREAD_VISIBILITIES } from './thread-state'
import { THREAD_FIELD, storedThreadStatus, syncThreadStatus } from './thread-write'

const id = z.int().positive()
/** The document, named by the column its thread rows use: `{ article: 3 }`. */
const documentShape = { article: id.optional(), course: id.optional(), publication: id.optional() }

const messageSchema = z.object({
  ...documentShape,
  // The server makes a message. A body that says another kind is a mistake, not a message.
  kind: z.literal('message').optional(),
  body: z.string().trim().min(1, 'Write a message.').max(MESSAGE_MAX_LENGTH),
  // `internal`: a note for the admins and the assigned reviewers only.
  visibility: z.enum(THREAD_VISIBILITIES).default('public'),
})

const markSchema = z.object({ ...documentShape, event: id })

const refuse = (status: number, error: string) => Response.json({ error }, { status })

/**
 * The checks every thread write shares: a signed-in account on this site's own
 * pages, a body of the schema, one named document the account may open
 * (`allowed`: its part, `null` for none). The part comes before the existence
 * answer, so a stranger learns nothing about ids. Returns the result or the
 * refusal to send.
 */
const openThread = async <Shape extends z.ZodType<Record<string, unknown>>, Part extends object>(
  req: PayloadRequest,
  schema: Shape,
  allowed: (req: PayloadRequest, document: ThreadDocument) => Promise<Part | null>,
): Promise<({ body: z.infer<Shape>; document: ThreadDocument } & Part) | Response> => {
  if (!req.user) return refuse(401, 'Sign in.')
  if (!isOwnOrigin(req)) return refuse(403, 'Wrong origin.')
  const raw: unknown = await req.json?.().catch(() => undefined)
  const parsed = schema.safeParse(raw)
  if (!parsed.success) return refuse(400, parsed.error.issues[0]?.message ?? 'Bad request.')
  const document = threadDocumentOf(parsed.data)
  if (!document) return refuse(400, 'Name one document: article, course or publication.')
  const part = await allowed(req, document)
  if (!part) return refuse(403, 'Not allowed.')
  const found = await req.payload.findByID({
    collection: document.collection,
    id: document.id,
    depth: 0,
    select: {},
    disableErrors: true,
    overrideAccess: true,
    req,
  })
  return found ? { body: parsed.data, document, ...part } : refuse(404, 'No such document.')
}

/**
 * `POST /api/thread-events/message`: the one write of a thread over HTTP. An
 * admin, an owner or an assigned reviewer of the document adds a message; `change` and `status`
 * events come only from the review hooks. A document that was never sent for
 * review has no thread, so a message to it is refused (409) and cannot open one.
 * An admin or an assigned reviewer may make it an `internal` note, which no
 * owner reads; anyone else is refused (403). An internal note does not move
 * the thread status. The server sets `actor`, `side` and `at`. It runs under the document's row lock, so the thread status it syncs
 * is the one the next move sees. Never an update or a delete.
 */
export const messageEndpoint: Endpoint = {
  path: '/message',
  method: 'post',
  handler: async (req) => {
    const opened = await openThread(req, messageSchema, threadPartOf)
    if (opened instanceof Response) return opened
    const { body, document, role, internal } = opened
    if (body.visibility === 'internal' && !internal) return refuse(403, 'Not allowed.')
    const user = req.user!
    const doc = await inTransaction(req, async () => {
      await requireRowLock(req, document.collection, document.id)
      // Again under the lock, which an unassign also takes: a reviewer removed meanwhile writes nothing.
      const now = await threadPartOf(req, document)
      if (!now || now.role !== role || (body.visibility === 'internal' && !now.internal)) {
        return 'refused' as const
      }
      if (!(await storedThreadStatus(req, document.collection, document.id))) return null
      const created = await req.payload.create({
        collection: 'thread-events',
        data: {
          [THREAD_FIELD[document.collection]]: document.id,
          kind: 'message',
          // The side is the account's role, so an admin who owns a document still speaks as admin.
          side: role,
          actor: user.id,
          at: new Date().toISOString(),
          body: body.body,
          visibility: body.visibility,
        },
        depth: 0,
        overrideAccess: true,
        req,
      })
      await syncThreadStatus(req, document.collection, document.id)
      return created
    })
    if (doc === 'refused') return refuse(403, 'Not allowed.')
    return doc
      ? Response.json({ doc }, { status: 201 })
      : refuse(409, 'This document has no thread. Send it for review first.')
  },
}

/** `a` is later than `b` in the thread's order: time, then id. */
const isLater = (a: { at: string; id: number }, b: { at: string; id: number }) =>
  (Date.parse(a.at) - Date.parse(b.at) || a.id - b.id) > 0

/** Reading is the part a read mark needs: a former reviewer marks the events it still reads. */
const reader = async (req: PayloadRequest, document: ThreadDocument) =>
  (await readsThreadOf(req, document)) ? {} : null

/**
 * `POST /api/thread-reads/mark`: the account has read the thread up to `event`.
 * One row per account and document: the first mark makes it, every later mark
 * updates it (200, never a unique-index error). A mark never moves the row back
 * to an earlier event, so two tabs that mark out of order keep the newer one.
 * The document's row lock orders two marks of the same thread. An event the
 * account may not read (an internal note for an owner, an event after the
 * closing one for a former reviewer) is not in its thread: the same answer as
 * an id that does not exist.
 */
export const markEndpoint: Endpoint = {
  path: '/mark',
  method: 'post',
  handler: async (req) => {
    const opened = await openThread(req, markSchema, reader)
    if (opened instanceof Response) return opened
    const { body, document } = opened
    const column = THREAD_FIELD[document.collection]
    const read = { depth: 0, overrideAccess: true, req } as const
    const row = await inTransaction(req, async () => {
      await requireRowLock(req, document.collection, document.id)
      // The thread's read rule decides, as for every other read of an event.
      const {
        docs: [event],
      } = await req.payload.find({
        collection: 'thread-events',
        where: { and: [{ id: { equals: body.event } }, { [column]: { equals: document.id } }] },
        limit: 1,
        pagination: false,
        depth: 0,
        user: req.user,
        overrideAccess: false,
        req,
      })
      if (!event) return null
      const {
        docs: [stored],
      } = await req.payload.find({
        collection: 'thread-reads',
        where: { and: [{ user: { equals: req.user!.id } }, { [column]: { equals: document.id } }] },
        limit: 1,
        pagination: false,
        ...read,
      })
      if (!stored) {
        return req.payload.create({
          collection: 'thread-reads',
          data: { user: req.user!.id, [column]: document.id, last_read_event: event.id },
          ...read,
        })
      }
      const last = stored.last_read_event
        ? await req.payload.findByID({
            collection: 'thread-events',
            id: Number(relId(stored.last_read_event)),
            disableErrors: true,
            ...read,
          })
        : null
      if (last && !isLater(event, last)) return stored
      return req.payload.update({
        collection: 'thread-reads',
        id: stored.id,
        data: { last_read_event: event.id },
        ...read,
      })
    })
    return row ? Response.json({ doc: row }) : refuse(400, 'That event is not in this thread.')
  },
}
