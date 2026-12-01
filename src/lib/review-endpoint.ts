import { APIError, ValidationError, type Endpoint, type PayloadRequest } from 'payload'

import { isAdminUser } from '@/access'

import { inTransaction } from './in-transaction'
import { latestVersionOf } from './latest-version'
import { requestOrigin, siteOrigin } from './origin'
import { relId } from './relation'
import { checkMove, parseCommit, type ReviewCommit } from './review-moves'
import { REVIEW_EVENT_FIELD } from './reviewed-collections'
import type { ReviewedCollection } from './reviewed-fields'
import { requireRowLock, rowIdOf } from './row-lock'

type Outcome = { ok: true; repeated?: true }

/** A refused decision. It is thrown, so the transaction rolls back and frees the lock. */
class Refusal extends Error {
  constructor(
    readonly status: 400 | 409,
    readonly body: { error: string; field?: string },
  ) {
    super(body.error)
  }
}

/** The same admin already made this decision on the copy the request saw. */
const isRepeat = async (
  req: PayloadRequest,
  collection: ReviewedCollection,
  id: number,
  commit: ReviewCommit,
) => {
  const {
    docs: [last],
  } = await req.payload.find({
    collection: 'review-events',
    where: { [REVIEW_EVENT_FIELD[collection]]: { equals: id } },
    // The newest row: the reverse of the history's order (review-history.ts).
    sort: ['-at', '-id'],
    limit: 1,
    depth: 0,
    overrideAccess: true,
    req,
  })
  return (
    last !== undefined &&
    last.to === commit.to &&
    relId(last.actor) === req.user?.id &&
    Date.parse(last.at) > Date.parse(commit.updatedAt)
  )
}

/**
 * One decision, after the row lock, so every read below is what the write
 * replaces: a repeat is answered, a changed or no longer submitted copy is
 * refused as stale, and then only a move of the table is written.
 */
const decide = async (
  req: PayloadRequest,
  collection: ReviewedCollection,
  id: number,
  commit: ReviewCommit,
): Promise<Outcome> => {
  const { payload } = req
  await requireRowLock(req, collection, id)
  const as = { user: req.user, overrideAccess: false, req } as const
  // An unknown id is a 404.
  await payload.findByID({ collection, id, depth: 0, select: {}, ...as })
  const latest = await latestVersionOf(payload, collection, id, as)

  if (await isRepeat(req, collection, id, commit)) return { ok: true, repeated: true }

  const review = latest?.version.review
  if (
    !latest ||
    review?.status !== 'submitted' ||
    Date.parse(latest.updatedAt) !== Date.parse(commit.updatedAt)
  ) {
    throw new Refusal(409, { error: 'stale' })
  }

  const move = checkMove(review.request ?? 'changes', commit, collection)
  if (!move.ok) throw new Refusal(400, { error: move.message, field: move.field })

  const approved = commit.to === 'approved'
  const hasTier = payload.collections[collection].config.flattenedFields.some(
    ({ name }) => name === 'tier',
  )
  const cycle = approved && collection === 'courses' ? commit.cycle : null
  if (
    cycle !== null &&
    !(await payload.findByID({
      collection: 'cycles',
      id: cycle,
      depth: 0,
      select: {},
      disableErrors: true,
      overrideAccess: true,
      req,
    }))
  ) {
    throw new Refusal(400, { error: 'No such cycle.', field: 'cycle' })
  }

  await payload.update({
    collection,
    id,
    // An approval publishes. The review hooks turn a return or a decline on a
    // live document into a draft save of the copy.
    draft: false,
    depth: 0,
    data: {
      review: { status: commit.to, review_note: commit.note },
      ...(approved && hasTier && commit.tier ? { tier: commit.tier } : {}),
      ...(cycle === null ? {} : { cycle }),
    },
    ...as,
  })
  return { ok: true }
}

const refuse = (status: number, body: { error: string; field?: string }) =>
  Response.json(body, { status })

/**
 * `POST /api/{collection}/{id}/review`: an admin's decision on a submission,
 * checked against the copy the admin saw (`updatedAt`) under the row lock.
 */
export const reviewEndpoint = (collection: ReviewedCollection): Endpoint => ({
  path: '/:id/review',
  method: 'post',
  handler: async (req) => {
    if (!isAdminUser(req.user)) return refuse(403, { error: 'Admins only.' })
    // Payload takes the session cookie from any origin here, so this is the
    // check that a page of another site did not send the decision.
    const origin = req.headers.get('origin')
    if (!origin || (origin !== siteOrigin() && origin !== requestOrigin(req))) {
      return refuse(403, { error: 'Wrong origin.' })
    }
    try {
      const id = rowIdOf(req.routeParams?.id)
      // A body that is not JSON is refused like any other bad body.
      const body: unknown = await req.json?.().catch(() => undefined)
      const parsed = parseCommit(body)
      if (!parsed.ok) return refuse(400, { error: parsed.message, field: parsed.field })
      return Response.json(
        await inTransaction(req, () => decide(req, collection, id, parsed.commit)),
      )
    } catch (error) {
      if (error instanceof Refusal) return refuse(error.status, error.body)
      if (error instanceof ValidationError) {
        // The first failing field's own message says what to fix ("Set up registration on the cycle...").
        const [first] = error.data?.errors ?? []
        return refuse(error.status, { error: first?.message ?? error.message, field: first?.path })
      }
      if (error instanceof APIError) return refuse(error.status, { error: error.message })
      throw error
    }
  },
})
