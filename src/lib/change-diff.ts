import type { PayloadRequest } from 'payload'

import { localeOf } from '@/i18n/routing'

import { changePartsOf, entryChanges, type Entry, type PartLookup } from './change-parts'
import { LATEST_VERSION_SORT } from './latest-version'
import { relIds } from './relation'
import { diffBaseId, labelKey, RELATED, type LabelTarget } from './review-diff'
import type { ReviewedDoc } from './review-status'
import { REVIEW_EVENT_FIELD } from './reviewed-collections'
import type { ReviewedCollection } from './reviewed-fields'
import type { ChangePart } from './thread-parts'

/** A saved copy of a document, with every locale and no relation loaded. */
export type Copy = { versionId: number; autosave: boolean; doc: ReviewedDoc }

type Stored = { id: number | string; updatedAt: string; autosave?: boolean | null; version: object }

const copyOf = (id: number, row: Stored): Copy => ({
  versionId: Number(row.id),
  autosave: row.autosave === true,
  doc: { ...row.version, id, updatedAt: row.updatedAt } as ReviewedDoc,
})

/**
 * The newest saved copies of a document, newest first. Read in the request's
 * transaction, so a save's own copy is the first. A publish snapshot is no copy.
 */
export const latestCopies = async (
  req: PayloadRequest,
  collection: ReviewedCollection,
  id: number,
  limit: number,
): Promise<Copy[]> => {
  // The adapter, not `payload.findVersions`: no access or hook runs, and every locale comes back.
  const { docs } = await req.payload.db.findVersions({
    collection,
    where: { parent: { equals: id }, snapshot: { not_equals: true } },
    // The copy this write makes or overwrites has the highest id.
    sort: '-id',
    limit,
    locale: 'all',
    pagination: false,
    req,
  })
  return docs.map((row) => copyOf(id, row as unknown as Stored))
}

/** One saved copy by its version id, or null when it was pruned. */
export const copyById = async (
  req: PayloadRequest,
  collection: ReviewedCollection,
  id: number,
  versionId: number,
): Promise<Copy | null> => {
  const row = await req.payload.findVersionByID({
    collection,
    id: String(versionId),
    depth: 0,
    locale: 'all',
    disableErrors: true,
    overrideAccess: true,
    req,
  })
  return row ? copyOf(id, row as unknown as Stored) : null
}

const loadLookup = async (
  req: PayloadRequest,
  collection: ReviewedCollection,
  docs: (ReviewedDoc | null)[],
): Promise<PartLookup> => {
  const wanted: Record<LabelTarget, Set<number>> = {
    people: new Set(),
    articles: new Set(),
    media: new Set(),
  }
  for (const [field, target] of Object.entries(RELATED[collection]))
    for (const doc of docs) for (const id of relIds(doc?.[field])) wanted[target].add(id)
  const names = new Map<string, string>()
  const covers = new Map<number, { src: string; alt: string }>()
  const locale = localeOf(req.locale)
  const load = async (target: LabelTarget, label: 'name' | 'title' | 'alt') => {
    if (wanted[target].size === 0) return
    const { docs: rows } = await req.payload.find({
      collection: target,
      where: { id: { in: [...wanted[target]] } },
      select: target === 'media' ? { alt: true, url: true } : { [label]: true },
      depth: 0,
      pagination: false,
      locale,
      overrideAccess: true,
      req,
    })
    for (const row of rows as unknown as Record<string, unknown>[]) {
      const id = Number(row.id)
      const text = row[label]
      if (typeof text === 'string' && text) names.set(labelKey(target, id), text)
      if (target === 'media' && typeof row.url === 'string')
        covers.set(id, { src: row.url, alt: typeof text === 'string' ? text : '' })
    }
  }
  await load('people', 'name')
  await load('articles', 'title')
  await load('media', 'alt')
  return { names, covers }
}

/** The parts of `current` against `base` (null: a first send). Reads the related names it needs. */
export const partsBetween = async (
  req: PayloadRequest,
  collection: ReviewedCollection,
  base: ReviewedDoc | null,
  current: ReviewedDoc,
): Promise<ChangePart[]> =>
  changePartsOf(collection, base, current, await loadLookup(req, collection, [base, current]))

/** The review moves of a document and its live row: what the base of a diff is picked from. */
const baseFactsOf = async (req: PayloadRequest, collection: ReviewedCollection, id: number) => {
  const { docs } = await req.payload.find({
    collection: 'review-events',
    where: { [REVIEW_EVENT_FIELD[collection]]: { equals: id } },
    sort: ['at', 'id'],
    select: { to: true, version: true },
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  const main = (await req.payload.findByID({
    collection,
    id,
    draft: false,
    joins: false as never,
    depth: 0,
    locale: 'all',
    disableErrors: true,
    overrideAccess: true,
    req,
  })) as unknown as ReviewedDoc | null
  return {
    history: docs.map(({ to, version }) => ({ to, version: version ?? null })),
    main,
    live: main?._status === 'published',
  }
}

type SessionRow = { id: number | string; title?: unknown; position?: number | null }

/** Sessions as entries, in the order they were planned in. */
const sessionEntries = (rows: SessionRow[]): Entry[] =>
  rows
    .toSorted((a, b) => (a.position ?? 0) - (b.position ?? 0) || Number(a.id) - Number(b.id))
    .map((row) => ({ id: String(row.id), title: row.title }))

/**
 * A course's sessions are rows of their own (ADR 0011): a save of one makes no
 * course copy. So the part compares the sessions now with each session's
 * newest saved copy at the base's time. A deleted session takes its copies
 * with it, so it shows as gone only when it was deleted after that time and
 * its copies are still kept.
 */
const sessionsPart = async (
  req: PayloadRequest,
  id: number,
  since: string,
): Promise<ChangePart[]> => {
  // The adapter: no access or hook runs, and every locale comes back.
  const read = { pagination: false, locale: 'all', req } as const
  const [{ docs: now }, { docs: copies }] = await Promise.all([
    req.payload.db.find({ collection: 'sessions', where: { course: { equals: id } }, ...read }),
    req.payload.db.findVersions({
      collection: 'sessions',
      where: {
        and: [{ 'version.course': { equals: id } }, { updatedAt: { less_than_equal: since } }],
      },
      sort: LATEST_VERSION_SORT,
      ...read,
    }),
  ])
  const then = new Map<string, SessionRow>()
  for (const copy of copies as unknown as { parent: unknown; version: SessionRow }[]) {
    const parent = String(relIds(copy.parent)[0] ?? '')
    if (parent && !then.has(parent)) then.set(parent, { ...copy.version, id: parent })
  }
  const part = entryChanges(
    'sessions',
    sessionEntries([...then.values()]),
    sessionEntries(now as unknown as SessionRow[]),
    (place) => `#${place + 1}`,
  )
  return part ? [part] : []
}

/**
 * The parts of `current` against the base: a version, the live row, or nothing
 * (a first send). A copy that was pruned leaves no parts: there is nothing to
 * compare. A course adds what its sessions changed since the base was saved.
 */
const partsFrom = async (
  req: PayloadRequest,
  collection: ReviewedCollection,
  id: number,
  current: ReviewedDoc,
  baseId: 'live' | number | null,
  main: ReviewedDoc | null,
): Promise<ChangePart[]> => {
  if (baseId === null) return partsBetween(req, collection, null, current)
  const base = baseId === 'live' ? main : (await copyById(req, collection, id, baseId))?.doc
  if (!base) return []
  const parts = await partsBetween(req, collection, base, current)
  if (collection !== 'courses' || typeof base.updatedAt !== 'string') return parts
  return [...parts, ...(await sessionsPart(req, id, base.updatedAt))]
}

/**
 * What an owner's send changed, read in the move's transaction: the latest
 * copy against the copy the admin last saw (the live row for a live item), as
 * the To review pane reads it. A first send has the `submission` part.
 */
export const ownerSendParts = async (
  req: PayloadRequest,
  collection: ReviewedCollection,
  id: number,
  { resend = false }: { resend?: boolean } = {},
): Promise<ChangePart[]> => {
  const [current] = await latestCopies(req, collection, id, 1)
  if (!current) return []
  const { history, main, live } = await baseFactsOf(req, collection, id)
  // A resend is read against the version sent before it: the second newest `submitted`
  // move, the newest being this send (its row is written first).
  const sentBefore = resend ? history.filter(({ to }) => to === 'submitted').at(-2) : undefined
  const baseId = sentBefore?.version ?? diffBaseId(history, live)
  return partsFrom(req, collection, id, current.doc, baseId, main)
}

/**
 * What an owner has changed and not sent: what `ownerSendParts` would write
 * now. While a submission waits, the base is the version sent last.
 */
export const unsentParts = async (
  req: PayloadRequest,
  collection: ReviewedCollection,
  id: number,
  { waiting }: { waiting: boolean },
): Promise<ChangePart[]> => {
  const [current] = await latestCopies(req, collection, id, 1)
  if (!current) return []
  const { history, main, live } = await baseFactsOf(req, collection, id)
  const sent = waiting ? history.findLast(({ to }) => to === 'submitted') : undefined
  const baseId = sent?.version ?? diffBaseId(history, live)
  return partsFrom(req, collection, id, current.doc, baseId, main)
}
