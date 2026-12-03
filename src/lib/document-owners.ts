import type { Payload, PayloadRequest, Where } from 'payload'

import { LATEST_VERSION_SORT } from './latest-version'
import { REVIEWED } from './reviewed-collections'
import type { ReviewedCollection } from './reviewed-fields'
import { relId } from './relation'

/**
 * The reviewed documents a person owns, by collection. A document belongs to
 * the people on its LATEST version, the same copy `readableLatestVersion`
 * (src/lib/latest-version.ts) reads: an old version that still lists a removed
 * owner grants nothing, and of two copies that tie for latest the one with the
 * highest id decides. The thread rules read it for the REST rule and the Inbox
 * source alike, so "who owns a document" has one definition.
 */
export type OwnedDocuments = Record<ReviewedCollection, number[]>

type Latest = { parent?: unknown; version?: Record<string, unknown> }

const ownedIn = async (
  payload: Payload,
  req: PayloadRequest,
  { collection, owners }: { collection: ReviewedCollection; owners: string },
  person: number,
) => {
  const read = { collection, depth: 0, pagination: false, overrideAccess: true, req } as const
  const { docs: candidates } = await payload.findVersions({
    ...read,
    where: { latest: { equals: true }, [`version.${owners}`]: { contains: person } },
    select: { parent: true },
  })
  const parents = [...new Set(candidates.flatMap(({ parent }) => relId(parent) ?? []))].map(Number)
  if (parents.length === 0) return []
  // WARNING: two rows can both be flagged latest when their timestamps tie; the newest id wins.
  const { docs: latest } = await payload.findVersions({
    ...read,
    where: { latest: { equals: true }, parent: { in: parents } },
    sort: LATEST_VERSION_SORT,
    select: { parent: true, version: { [owners]: true } },
  })
  const picked = new Map<number, Latest>()
  for (const row of latest as unknown as Latest[]) {
    const parent = Number(relId(row.parent))
    if (!picked.has(parent)) picked.set(parent, row)
  }
  return [...picked].flatMap(([parent, row]) => {
    const people = row.version?.[owners]
    return Array.isArray(people) && people.some((entry) => Number(relId(entry as never)) === person)
      ? [parent]
      : []
  })
}

export const ownedDocuments = async (
  payload: Payload,
  req: PayloadRequest,
  person: number,
): Promise<OwnedDocuments> => {
  const entries = await Promise.all(
    REVIEWED.map(async (entry) => [entry.collection, await ownedIn(payload, req, entry, person)]),
  )
  return Object.fromEntries(entries) as OwnedDocuments
}

const noDocuments = (): OwnedDocuments => ({ articles: [], courses: [], publications: [] })

/**
 * A `thread-reviewers` row is active while the thread is open: both end
 * columns empty. When the thread closes the row keeps the closing event
 * (`ended_at`, `ended_event_id`), and the account reads the thread up to that
 * event and nothing after it. A row with only one of the two is neither: it
 * grants nothing.
 */
export const ACTIVE_REVIEWER: Where = {
  and: [{ ended_at: { exists: false } }, { ended_event_id: { exists: false } }],
}

type ReviewerEnd = { ended_at?: string | null; ended_event_id?: number | null }

/** `ACTIVE_REVIEWER` for a row already read. */
export const isActiveReviewer = (row: ReviewerEnd): boolean =>
  row.ended_at == null && row.ended_event_id == null

/** The thread of a closed review round, as one former reviewer reads it: up to its closing event. */
export type ArchivedThread = { id: number; endedAt: string; endedEventId: number }

export type ArchivedDocuments = Record<ReviewedCollection, ArchivedThread[]>

type ReviewerRowRead = Record<string, unknown> & ReviewerEnd

/** The `thread-reviewers` rows of one account: those it reviews now, and the closed rounds it reviewed. */
const reviewerRowsOf = async (payload: Payload, req: PayloadRequest, account: number) => {
  const { docs } = await payload.find({
    collection: 'thread-reviewers',
    where: { user: { equals: account } },
    select: {
      article: true,
      course: true,
      publication: true,
      ended_at: true,
      ended_event_id: true,
    },
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  const assigned = noDocuments()
  const archived: ArchivedDocuments = { articles: [], courses: [], publications: [] }
  for (const row of docs as unknown as ReviewerRowRead[]) {
    const document = threadDocumentOf(row)
    if (!document) continue
    const { ended_at: endedAt, ended_event_id: endedEventId } = row
    if (isActiveReviewer(row)) assigned[document.collection].push(document.id)
    else if (typeof endedAt === 'string' && Number.isSafeInteger(endedEventId)) {
      archived[document.collection].push({
        id: document.id,
        endedAt,
        endedEventId: endedEventId as number,
      })
    }
  }
  return { assigned, archived }
}

/**
 * The reviewed documents an account reviews now: an active `thread-reviewers`
 * row names it. A closed round's row grants no draft, version or preview.
 */
export const assignedDocuments = async (
  payload: Payload,
  req: PayloadRequest,
  account: number,
): Promise<OwnedDocuments> => (await reviewerRowsOf(payload, req, account)).assigned

/** The accounts that review one document now: its active rows. */
export const reviewerAccounts = async (
  payload: Payload,
  req: PayloadRequest,
  { kind, id }: Pick<ThreadDocument, 'kind' | 'id'>,
): Promise<number[]> => {
  const { docs } = await payload.find({
    collection: 'thread-reviewers',
    where: { and: [{ [kind]: { equals: id } }, ACTIVE_REVIEWER] },
    select: { user: true },
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  return docs.flatMap((row) => {
    const account = relId(row.user as never)
    return typeof account === 'number' ? [account] : []
  })
}

/**
 * The threads a non-admin account takes part in: the documents its person
 * owns now, those it reviews now (`assigned`), and the closed rounds it
 * reviewed (`archived`), each read up to its closing event. The one answer
 * behind every thread read, write, the Inbox source and its badge.
 */
export type ThreadParticipation = {
  owned: OwnedDocuments
  assigned: OwnedDocuments
  archived: ArchivedDocuments
}

export const threadParticipation = async (
  payload: Payload,
  req: PayloadRequest,
  { account, person }: { account: number; person: number | null },
): Promise<ThreadParticipation> => {
  const [owned, { assigned, archived }] = await Promise.all([
    person === null ? noDocuments() : ownedDocuments(payload, req, person),
    reviewerRowsOf(payload, req, account),
  ])
  return { owned, assigned, archived }
}

/** The closed round of one thread the account reviewed, if any. */
export const archivedIn = (
  { archived }: ThreadParticipation,
  { collection, id }: { collection: ReviewedCollection; id: number },
): ArchivedThread | null => archived[collection].find((thread) => thread.id === id) ?? null

/**
 * The part an account plays in one thread, the side it writes on. An owner who
 * is also assigned speaks as the owner. A former reviewer has none: it reads,
 * and writes nothing.
 */
export const roleIn = (
  { owned, assigned }: ThreadParticipation,
  { collection, id }: { collection: ReviewedCollection; id: number },
): 'owner' | 'reviewer' | null =>
  owned[collection].includes(id) ? 'owner' : assigned[collection].includes(id) ? 'reviewer' : null

/** Whether the account reads a thread: it owns it, reviews it, or reviewed a closed round of it. */
export const readsThread = (
  participation: ThreadParticipation,
  document: { collection: ReviewedCollection; id: number },
): boolean =>
  roleIn(participation, document) !== null || archivedIn(participation, document) !== null

/** Whether the account takes part in any thread. */
export const takesPart = ({ owned, assigned, archived }: ThreadParticipation): boolean =>
  REVIEWED.some(
    ({ collection }) =>
      owned[collection].length + assigned[collection].length + archived[collection].length > 0,
  )

/**
 * The `thread-reviewers` rows the account reads: those of the threads it owns
 * or reviews now. A former reviewer reads none, so no row tells it that a
 * thread opened again. `null`: none.
 */
export const whereParticipant = ({ owned, assigned }: ThreadParticipation): Where | null => {
  const clauses = REVIEWED.flatMap(({ collection, kind }) => {
    const ids = [...new Set([...owned[collection], ...assigned[collection]])]
    return ids.length > 0 ? [{ [kind]: { in: ids } }] : []
  })
  return clauses.length > 0 ? { or: clauses } : null
}

/**
 * Whether the account reads a thread's internal notes, and may write one: an
 * admin (`'all'`) or an assigned reviewer of the document. Never an owner as
 * such. The one answer behind the read rule, the message endpoint, the read
 * mark, the live recipients and the Inbox.
 */
export const seesInternalNotes = (
  reach: 'all' | ThreadParticipation,
  { collection, id }: { collection: ReviewedCollection; id: number },
): boolean => reach === 'all' || reach.assigned[collection].includes(id)

/**
 * The `thread-events` rows a non-admin account reads: every event of a thread
 * it reviews, only the `public` events of one it owns and does not review, and
 * of a closed round it reviewed, and does not own now, every event up to the closing one. An event
 * after the closing one, or one changed after it (a later time), stays out.
 * `null`: it takes part in none.
 */
export const whereThreadEventReader = ({
  owned,
  assigned,
  archived,
}: ThreadParticipation): Where | null => {
  const clauses = REVIEWED.flatMap(({ collection, kind }): Where[] => {
    const reviews = [...new Set(assigned[collection])]
    const ownsOnly = owned[collection].filter((id) => !reviews.includes(id))
    // An owner never reads internal notes, so an owner reads no closed round either.
    const closed = archived[collection].filter(
      ({ id }) => !reviews.includes(id) && !owned[collection].includes(id),
    )
    return [
      ...(reviews.length > 0 ? [{ [kind]: { in: reviews } }] : []),
      ...(ownsOnly.length > 0
        ? [{ and: [{ [kind]: { in: ownsOnly } }, { visibility: { equals: 'public' } }] }]
        : []),
      ...closed.map(({ id, endedAt, endedEventId }): Where => ({
        and: [
          { [kind]: { equals: id } },
          { id: { less_than_equal: endedEventId } },
          { at: { less_than_equal: endedAt } },
        ],
      })),
    ]
  })
  return clauses.length > 0 ? { or: clauses } : null
}

/** The reviewed document a thread row names: its collection, its column and its id. */
export type ThreadDocument = {
  collection: ReviewedCollection
  kind: (typeof REVIEWED)[number]['kind']
  id: number
}

/**
 * The document a request body or a row names. Exactly one column of a thread
 * row is set (`thread-events`, `thread-reads`), so none or two is `null`.
 */
export const threadDocumentOf = (
  row: Record<string, unknown> | undefined,
): ThreadDocument | null => {
  const named = REVIEWED.flatMap(({ collection, kind }) => {
    const id = relId(row?.[kind] as never)
    return id == null ? [] : [{ collection, kind, id: Number(id) }]
  })
  const [only] = named
  return named.length === 1 && Number.isSafeInteger(only.id) && only.id > 0 ? only : null
}
