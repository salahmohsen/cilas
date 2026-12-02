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

/**
 * The rows of a table that names a reviewed document (one column per kind,
 * `thread-events` and `thread-reads` among them) whose document the person owns.
 * `null`: they own none.
 */
export const whereOwnedDocument = (owned: OwnedDocuments): Where | null => {
  const clauses = REVIEWED.flatMap(({ collection, kind }) =>
    owned[collection].length > 0 ? [{ [kind]: { in: owned[collection] } }] : [],
  )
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
