import type { Endpoint, PayloadRequest, Where } from 'payload'
import * as z from 'zod'

import { isAdminUser, personOf, threadRoleOf } from '@/access'
import type { User } from '@/payload-types'

import { documentLinks } from './document-href'
import { threadRecipients } from './realtime/thread-publish'
import { isActiveReviewer, ownedDocuments, type ThreadDocument } from './document-owners'
import { inTransaction } from './in-transaction'
import { hasSignedIn } from './invitation'
import { actorOf, notify } from './notify'
import { isOwnOrigin } from './origin'
import { personNames } from './review-history'
import { adminRecipients } from './review-mail'
import { inboxPath, REVIEWED } from './reviewed-collections'
import type { ReviewedCollection } from './reviewed-fields'
import { requireRowLock } from './row-lock'
import { isOpenStatus, sendCount, type ReviewerMove } from './thread-state'
import { THREAD_FIELD, storedThreadStatus } from './thread-write'

/** The most accounts one search returns. */
export const CANDIDATES_MAX = 20

const QUERY_MAX = 100

const collectionSchema = z.enum(
  REVIEWED.map(({ collection }) => collection) as [ReviewedCollection, ...ReviewedCollection[]],
)
const id = z.coerce.number().int().positive()
const documentSchema = z.object({ collection: collectionSchema, id })
const assignSchema = documentSchema.extend({ userId: id })
const candidatesSchema = documentSchema.extend({ q: z.string().trim().max(QUERY_MAX) })
/** `version`: the send the reviewer saw, so a newer send is never approved unseen. */
const approveSchema = documentSchema.extend({ version: id })

const refuse = (status: number, error: string) => Response.json({ error }, { status })

const documentOf = ({ collection, id }: z.infer<typeof documentSchema>): ThreadDocument => ({
  collection,
  kind: REVIEWED.find((entry) => entry.collection === collection)!.kind,
  id,
})

/**
 * The checks every reviewer request shares: a body of the schema, a document
 * that exists. The caller's role is checked before, so a stranger learns
 * nothing about ids.
 */
const readBody = async <Shape extends z.ZodType<z.infer<typeof documentSchema>>>(
  req: PayloadRequest,
  schema: Shape,
  raw: unknown,
): Promise<{ body: z.infer<Shape>; document: ThreadDocument } | Response> => {
  const parsed = schema.safeParse(raw)
  if (!parsed.success) return refuse(400, parsed.error.issues[0]?.message ?? 'Bad request.')
  const document = documentOf(parsed.data)
  const found = await req.payload.findByID({
    collection: document.collection,
    id: document.id,
    depth: 0,
    select: {},
    disableErrors: true,
    overrideAccess: true,
    req,
  })
  return found ? { body: parsed.data, document } : refuse(404, 'No such document.')
}

const jsonOf = (req: PayloadRequest): Promise<unknown> =>
  req.json?.().catch(() => undefined) ?? Promise.resolve(undefined)

/**
 * A write also comes from this site's own pages. A same-origin GET carries no
 * `Origin` header, so the search reads with `readBody` alone.
 */
const readWrite = <Shape extends z.ZodType<z.infer<typeof documentSchema>>>(
  req: PayloadRequest,
  schema: Shape,
  raw: unknown,
) => (isOwnOrigin(req) ? readBody(req, schema, raw) : refuse(403, 'Wrong origin.'))

/** Only an admin assigns, unassigns and searches. A signed-out caller gets the same answer. */
const adminOnly = (req: PayloadRequest): Response | null =>
  isAdminUser(req.user) ? null : refuse(403, 'Only an admin may do this.')

const read = (req: PayloadRequest) => ({ depth: 0, overrideAccess: true, req }) as const

/** The reviewer row of one account on one document, if any: active, or of a closed round. */
const reviewerRow = async (req: PayloadRequest, document: ThreadDocument, account: number) => {
  const {
    docs: [row],
  } = await req.payload.find({
    collection: 'thread-reviewers',
    where: {
      and: [{ user: { equals: account } }, { [document.kind]: { equals: document.id } }],
    },
    limit: 1,
    pagination: false,
    ...read(req),
  })
  return row ?? null
}

/** Writes one `reviewer` event; the thread-events hook sends it live. */
const writeReviewerEvent = (
  req: PayloadRequest,
  document: ThreadDocument,
  data: { move: ReviewerMove; side: 'admin' | 'reviewer'; reviewer: number; version?: number },
) =>
  req.payload.create({
    collection: 'thread-events',
    data: {
      [THREAD_FIELD[document.collection]]: document.id,
      kind: 'reviewer',
      side: data.side,
      actor: req.user!.id,
      at: new Date().toISOString(),
      reviewer_move: data.move,
      reviewer: data.reviewer,
      ...(data.version !== undefined ? { version: data.version } : {}),
    },
    ...read(req),
  })

/** Whether an account may sign in: a password set, or Google. */
const ACTIVE: Where = { or: [{ activated_at: { exists: true } }, { sub: { exists: true } }] }

/**
 * `GET /api/thread-reviewers/candidates?q=&collection=&id=`: the active
 * accounts an admin may assign to a document, by name or email, at most
 * `CANDIDATES_MAX`. Whoever reads the thread already (`threadRecipients`:
 * admins, owners, active reviewers) is left out; a reviewer of a closed round
 * is a candidate again. Admins only.
 */
export const candidatesEndpoint: Endpoint = {
  path: '/candidates',
  method: 'get',
  handler: async (req) => {
    const denied = adminOnly(req)
    if (denied) return denied
    const opened = await readBody(req, candidatesSchema, {
      q: req.searchParams.get('q') ?? '',
      collection: req.searchParams.get('collection'),
      id: req.searchParams.get('id'),
    })
    if (opened instanceof Response) return opened
    const { body, document } = opened
    const like = body.q
    const [byName, readers] = await Promise.all([
      like
        ? Promise.all(
            (['en', 'ar'] as const).map((locale) =>
              req.payload.find({
                collection: 'people',
                where: { name: { like } },
                select: {},
                limit: 50,
                locale,
                ...read(req),
              }),
            ),
          ).then((results) => results.flatMap(({ docs }) => docs.map((person) => person.id)))
        : [],
      threadRecipients(req, document),
    ])
    const { docs } = await req.payload.find({
      collection: 'users',
      where: {
        and: [
          ACTIVE,
          ...(readers.length > 0 ? [{ id: { not_in: readers } }] : []),
          ...(like
            ? [
                {
                  or: [
                    { email: { like } },
                    ...(byName.length > 0 ? [{ person: { in: [...new Set(byName)] } }] : []),
                  ],
                },
              ]
            : []),
        ],
      },
      select: { email: true, person: true },
      sort: 'email',
      limit: CANDIDATES_MAX,
      ...read(req),
    })
    const names = await personNames(
      req.payload,
      req,
      docs.map((account) => account.id),
      req.locale === 'ar' ? 'ar' : 'en',
    )
    return Response.json({
      candidates: docs.map((account) => ({
        id: account.id,
        name: names.get(account.id) ?? '',
        email: account.email,
      })),
    })
  },
}

/**
 * `POST /api/thread-reviewers/assign` `{ collection, id, userId }`: an admin
 * makes an active account a reviewer of an open thread. Assigning a reviewer
 * again changes nothing (200); a reviewer of a closed round is assigned anew (201). A new reviewer gets a notification that opens the
 * thread, and the `assigned` event goes live to every reader, them included.
 */
export const assignEndpoint: Endpoint = {
  path: '/assign',
  method: 'post',
  handler: async (req) => {
    const denied = adminOnly(req)
    if (denied) return denied
    const opened = await readWrite(req, assignSchema, await jsonOf(req))
    if (opened instanceof Response) return opened
    const { body, document } = opened
    const account = (await req.payload.findByID({
      collection: 'users',
      id: body.userId,
      select: { roles: true, activated_at: true, sub: true, person: true },
      disableErrors: true,
      ...read(req),
    })) as Pick<User, 'id' | 'roles' | 'activated_at' | 'sub' | 'person'> | null
    if (!account || !hasSignedIn(account)) return refuse(400, 'Choose an active account.')
    if (isAdminUser(account)) return refuse(400, 'An admin reads every thread already.')
    const person = personOf(account)
    const result = await inTransaction(req, async () => {
      // Under the lock, so an owner added meanwhile is never made a reviewer.
      await requireRowLock(req, document.collection, document.id)
      if (
        person !== null &&
        (await ownedDocuments(req.payload, req, person))[document.collection].includes(document.id)
      ) {
        return 'owner' as const
      }
      if (!isOpenStatus(await storedThreadStatus(req, document.collection, document.id))) {
        return 'closed' as const
      }
      const stored = await reviewerRow(req, document, account.id)
      if (stored && isActiveReviewer(stored)) return { row: stored, created: false }
      const assignment = { assigned_by: req.user!.id, assigned_at: new Date().toISOString() }
      // A reviewer of a closed round starts this one afresh: the same row, active again.
      const row = stored
        ? await req.payload.update({
            collection: 'thread-reviewers',
            id: stored.id,
            data: {
              ...assignment,
              ended_at: null,
              ended_event_id: null,
              approved_at: null,
              approved_version: null,
            },
            ...read(req),
          })
        : await req.payload.create({
            collection: 'thread-reviewers',
            data: { user: account.id, [document.kind]: document.id, ...assignment },
            ...read(req),
          })
      await writeReviewerEvent(req, document, {
        move: 'assigned',
        side: 'admin',
        reviewer: account.id,
      })
      await notify(
        req.payload,
        [account.id],
        {
          kind: 'review_assigned',
          description: 'You are asked to review this work.',
          link: inboxPath(document.collection, document.id),
          item: documentLinks(document.collection, document.id),
          actor: await actorOf(req.payload, personOf(req.user)),
        },
        req,
      )
      return { row, created: true }
    })
    if (result === 'owner') return refuse(400, 'An owner reads this thread already.')
    if (result === 'closed') return refuse(409, 'This thread is closed.')
    return Response.json({ doc: result.row }, { status: result.created ? 201 : 200 })
  },
}

/**
 * `POST /api/thread-reviewers/unassign` `{ collection, id, userId }`: an admin
 * takes a reviewer off a thread, a former reviewer of a closed round too. The
 * `unassigned` event is written before the row goes, so it reaches an active
 * reviewer too: their open Inbox reads the page again and the thread leaves
 * it. From the next request they read nothing of the thread or its draft, its
 * closed rounds included. Unassigning someone who is not assigned changes
 * nothing (200).
 */
export const unassignEndpoint: Endpoint = {
  path: '/unassign',
  method: 'post',
  handler: async (req) => {
    const denied = adminOnly(req)
    if (denied) return denied
    const opened = await readWrite(req, assignSchema, await jsonOf(req))
    if (opened instanceof Response) return opened
    const { body, document } = opened
    const removed = await inTransaction(req, async () => {
      await requireRowLock(req, document.collection, document.id)
      const stored = await reviewerRow(req, document, body.userId)
      if (!stored) return false
      await writeReviewerEvent(req, document, {
        move: 'unassigned',
        side: 'admin',
        reviewer: body.userId,
      })
      await req.payload.delete({ collection: 'thread-reviewers', id: stored.id, ...read(req) })
      return true
    })
    return Response.json({ removed })
  },
}

/**
 * `POST /api/thread-reviewers/approve` `{ collection, id, version }`: an
 * assigned reviewer says the review is done for the newest version the owner
 * sent. A `version` older than the newest send is refused (409). It
 * tells the admins and changes no review state: only an admin publishes or
 * declines. Approving the same version again changes nothing (200).
 */
export const approveEndpoint: Endpoint = {
  path: '/approve',
  method: 'post',
  handler: async (req) => {
    if (!req.user) return refuse(403, 'Only an assigned reviewer may do this.')
    const raw = await jsonOf(req)
    const parsed = documentSchema.safeParse(raw)
    if (parsed.success && (await threadRoleOf(req, parsed.data)) !== 'reviewer') {
      return refuse(403, 'Only an assigned reviewer may do this.')
    }
    const opened = await readWrite(req, approveSchema, raw)
    if (opened instanceof Response) return opened
    const { body, document } = opened
    const user = req.user
    const result = await inTransaction(req, async () => {
      await requireRowLock(req, document.collection, document.id)
      if (!isOpenStatus(await storedThreadStatus(req, document.collection, document.id))) {
        return 'closed' as const
      }
      const stored = await reviewerRow(req, document, user.id)
      if (!stored || !isActiveReviewer(stored)) return 'refused' as const
      const { docs: events } = await req.payload.find({
        collection: 'thread-events',
        where: { [document.kind]: { equals: document.id } },
        select: { kind: true, source: true },
        pagination: false,
        ...read(req),
      })
      const version = sendCount(events)
      if (body.version !== version) return 'stale' as const
      if (stored.approved_at && stored.approved_version === version) return stored
      const row = await req.payload.update({
        collection: 'thread-reviewers',
        id: stored.id,
        data: { approved_at: new Date().toISOString(), approved_version: version },
        ...read(req),
      })
      await writeReviewerEvent(req, document, {
        move: 'initial-approved',
        side: 'reviewer',
        reviewer: user.id,
        version,
      })
      const admins = await adminRecipients(req)
      await notify(
        req.payload,
        admins.map((admin) => admin.id),
        {
          kind: 'initially_approved',
          description: 'A reviewer gave an initial approval.',
          link: inboxPath(document.collection, document.id),
          item: documentLinks(document.collection, document.id),
          actor: await actorOf(req.payload, personOf(user)),
        },
        req,
      )
      return row
    })
    if (result === 'closed') return refuse(409, 'This thread is closed.')
    if (result === 'refused') return refuse(403, 'Only an assigned reviewer may do this.')
    if (result === 'stale') return refuse(409, 'A newer version was sent.')
    return Response.json({ doc: result })
  },
}
