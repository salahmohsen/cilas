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

/** The reviewed documents an account reviews: a `thread-reviewers` row names it. One find. */
export const assignedDocuments = async (
  payload: Payload,
  req: PayloadRequest,
  account: number,
): Promise<OwnedDocuments> => {
  const { docs } = await payload.find({
    collection: 'thread-reviewers',
    where: { user: { equals: account } },
    select: { article: true, course: true, publication: true },
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  const assigned = noDocuments()
  for (const row of docs) {
    const document = threadDocumentOf(row as Record<string, unknown>)
    if (document) assigned[document.collection].push(document.id)
  }
  return assigned
}

/** The accounts assigned to review one document. */
export const reviewerAccounts = async (
  payload: Payload,
  req: PayloadRequest,
  { kind, id }: Pick<ThreadDocument, 'kind' | 'id'>,
): Promise<number[]> => {
  const { docs } = await payload.find({
    collection: 'thread-reviewers',
    where: { [kind]: { equals: id } },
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
 * owns now, and those it is an assigned reviewer of. The one answer behind
 * every thread read, write, the Inbox source and its badge.
 */
export type ThreadParticipation = { owned: OwnedDocuments; assigned: OwnedDocuments }

export const threadParticipation = async (
  payload: Payload,
  req: PayloadRequest,
  { account, person }: { account: number; person: number | null },
): Promise<ThreadParticipation> => {
  const [owned, assigned] = await Promise.all([
    person === null ? noDocuments() : ownedDocuments(payload, req, person),
    assignedDocuments(payload, req, account),
  ])
  return { owned, assigned }
}

/** The part an account plays in one thread. An owner who is also assigned speaks as the owner. */
export const roleIn = (
  { owned, assigned }: ThreadParticipation,
  { collection, id }: { collection: ReviewedCollection; id: number },
): 'owner' | 'reviewer' | null =>
  owned[collection].includes(id) ? 'owner' : assigned[collection].includes(id) ? 'reviewer' : null

/** Whether the account takes part in any thread. */
export const takesPart = ({ owned, assigned }: ThreadParticipation): boolean =>
  REVIEWED.some(({ collection }) => owned[collection].length + assigned[collection].length > 0)

/**
 * The rows of a table that names a reviewed document (one column per kind,
 * `thread-events`, `thread-reads` and `thread-reviewers` among them) whose
 * thread the account takes part in. `null`: it takes part in none.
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
 * it reviews, and only the `public` events of one it owns and does not review.
 * `null`: it takes part in none.
 */
export const whereThreadEventReader = ({ owned, assigned }: ThreadParticipation): Where | null => {
  const clauses = REVIEWED.flatMap(({ collection, kind }): Where[] => {
    const reviews = [...new Set(assigned[collection])]
    const ownsOnly = owned[collection].filter((id) => !reviews.includes(id))
    return [
      ...(reviews.length > 0 ? [{ [kind]: { in: reviews } }] : []),
      ...(ownsOnly.length > 0
        ? [{ and: [{ [kind]: { in: ownsOnly } }, { visibility: { equals: 'public' } }] }]
        : []),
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
