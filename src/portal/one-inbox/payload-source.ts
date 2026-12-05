import 'server-only'

import type { Payload, PayloadRequest, Where } from 'payload'
import { createLocalReq } from 'payload'

import { isAdminUser, personOf } from '@/access'
import { WAITING_PROGRAMMES, waitingApplicantChoices } from '@/forms/applicants'
import { otherLocale, type Locale } from '@/i18n/routing'
import { unsentParts } from '@/lib/change-diff'
import { documentLinks, localizedLink, resolveNotificationLink } from '@/lib/document-href'
import { PORTAL_PATH } from '@/lib/portal-path'
import {
  archivedIn,
  assignedDocuments,
  isActiveReviewer,
  roleIn,
  seesInternalNotes,
  takesPart,
  threadParticipation,
  type ArchivedThread,
} from '@/lib/document-owners'
import { LATEST_VERSION_SORT } from '@/lib/latest-version'
import { isNotificationKind } from '@/lib/notification-kinds'
import { noteText } from '@/lib/notifications-client'
import { previewUrl } from '@/lib/preview-url'
import { relId, relIds } from '@/lib/relation'
import type { ReviewRequest, ReviewState } from '@/lib/review'
import { personNames } from '@/lib/review-history'
import { REVIEWED, reviewKey } from '@/lib/reviewed-collections'
import type { ReviewedCollection } from '@/lib/reviewed-fields'
import { peopleRows, profileOf } from '@/lib/space-members'
import type { ChangePart } from '@/lib/thread-parts'
import {
  isOpenStatus,
  startedLive,
  type PublishedTier,
  type ReviewerMove,
  type ThreadKind,
  type ThreadStatus,
  type ThreadVisibility,
} from '@/lib/thread-state'
import { titleOf } from '@/lib/title-of'
import type { User } from '@/payload-types'
import { latestRows } from '@/portal/needs/latest'

import { reviewerRoleOf } from './reviewer-role'
import { threadRow } from './thread-model'
import type {
  Actor,
  ApplicantsRow,
  DecisionOptions,
  InboxData,
  InboxFeed,
  InboxRow,
  InboxSource,
  ItemOwner,
  ItemReviewer,
  ItemThread,
  PublishTier,
  Side,
  ThreadEvent,
  UpdateRow,
} from './types'

export type EventRow = {
  id: number
  at: string
  actor?: number | { id: number } | null
  side: Side
  kind: ThreadKind
  body?: string | null
  visibility?: ThreadVisibility | null
  status?: 'published' | 'declined' | 'removed' | 'kept' | 'withdrawn' | null
  tier?: PublishedTier | null
  note?: string | null
  source?: 'owner-send' | 'dashboard-edit' | 'removal-request' | null
  version?: number | null
  /** A change's parts, stored by the save hook. */
  parts?: ChangePart[] | null
  reviewer_move?: ReviewerMove | null
  reviewer?: number | { id: number } | null
} & Partial<Record<'article' | 'course' | 'publication', number | { id: number } | null>>

type DocRow = {
  id: number
  title?: string | null
  tier?: string | null
  requested_tier?: string | null
  _status?: 'draft' | 'published' | null
} & Record<string, unknown>

const OWNER_NAME_FALLBACK = ''

/** The viewer's own opaque id: what the client compares an actor with. */
export const VIEWER_ACTOR_ID = 'person-0'

/**
 * The one event row, with the facts the union needs. A change's `parts` are
 * the ones its save stored. `names` gives the reviewer a `reviewer` event is about.
 */
export const eventOf = (
  row: EventRow,
  actor: Actor,
  sendNumber: number,
  names: ReadonlyMap<number, string | null>,
): ThreadEvent => {
  const base = { id: String(row.id), at: row.at, actor }
  switch (row.kind) {
    case 'message':
      return {
        ...base,
        kind: 'message',
        body: row.body ?? '',
        ...(row.visibility === 'internal' ? { visibility: 'internal' as const } : {}),
      }
    case 'change':
      return {
        ...base,
        kind: 'change',
        source: row.source ?? 'owner-send',
        ...(row.source === 'owner-send' || !row.source ? { version: sendNumber } : {}),
        parts: row.parts ?? [],
      }
    case 'status':
      return {
        ...base,
        kind: 'status',
        status: row.status ?? 'withdrawn',
        ...(row.tier ? { tier: row.tier } : {}),
        ...(row.note ? { note: row.note } : {}),
      }
    case 'reviewer': {
      const reviewer = relIds(row.reviewer)[0]
      return {
        ...base,
        kind: 'reviewer',
        move: row.reviewer_move ?? 'assigned',
        reviewer: {
          name: (reviewer === undefined ? null : names.get(reviewer)) ?? OWNER_NAME_FALLBACK,
        },
        ...(row.version != null ? { version: row.version } : {}),
      }
    }
  }
}

/** Every account an event names: its actor, and the reviewer it is about. */
export const accountsOf = (rows: readonly EventRow[]): number[] => [
  ...new Set(rows.flatMap((row) => [...relIds(row.actor), ...relIds(row.reviewer)])),
]

export const docOf = (row: EventRow) => {
  for (const { collection, kind } of REVIEWED) {
    const id = relId(row[kind] as never)
    if (id != null) return { collection, id: Number(id) }
  }
  return null
}

/** The most updates the list holds: the newest notifications of the viewer. */
const UPDATES = 30

/** The people who wait for a decision on a course or a programme, as one row. An admin decides them on the applicants page. */
export const applicantsRow = async (
  payload: Payload,
  req: PayloadRequest,
  user: User,
  locale: Locale,
): Promise<ApplicantsRow | null> => {
  if (!isAdminUser(user)) return null
  const [waiting, applied] = await Promise.all([
    waitingApplicantChoices(payload, user),
    payload.find({
      collection: 'form-submissions',
      where: WAITING_PROGRAMMES,
      select: { target: true },
      depth: 0,
      pagination: false,
      overrideAccess: true,
      req,
    }),
  ])
  const programmes = applied.docs.flatMap((submission) => {
    const programme =
      submission.target?.relationTo === 'programmes' ? relId(submission.target.value) : null
    return programme == null ? [] : [{ submission: submission.id, programme: Number(programme) }]
  })
  if (waiting.length === 0 && programmes.length === 0) return null
  const titlesOf = async (collection: 'courses' | 'programmes', ids: number[]) => {
    if (ids.length === 0) return []
    return (
      await payload.find({
        collection,
        where: { id: { in: [...new Set(ids)] } },
        sort: 'id',
        depth: 0,
        pagination: false,
        draft: true,
        select: { title: true },
        locale,
        fallbackLocale: otherLocale(locale),
        overrideAccess: true,
        req,
      })
    ).docs.map((doc) => ({
      title: titleOf(doc.title, locale) ?? '',
      count: ids.filter((id) => id === doc.id).length,
    }))
  }
  const [courseRows, programmeRows, newest] = await Promise.all([
    titlesOf(
      'courses',
      waiting.map(({ course }) => course),
    ),
    titlesOf(
      'programmes',
      programmes.map(({ programme }) => programme),
    ),
    payload.find({
      collection: 'form-submissions',
      where: { id: { in: [...waiting, ...programmes].map(({ submission }) => submission) } },
      sort: '-createdAt',
      limit: 1,
      depth: 0,
      select: { createdAt: true },
      overrideAccess: true,
      req,
    }),
  ])
  return {
    nature: 'applicants',
    key: 'applicants',
    courses: [...courseRows, ...programmeRows],
    at: newest.docs[0]?.createdAt ?? new Date().toISOString(),
    unread: true,
    href: localizedLink(`${PORTAL_PATH}/applicants`, locale),
  }
}

/**
 * The viewer's newest notifications that belong to no thread in `threads`: the
 * Updates of the list, and what the nav's unread dot looks at.
 */
export const updateNotes = async (
  payload: Payload,
  user: User,
  threads: readonly { collection: ReviewedCollection; id: number }[],
) => {
  const inThread = new Set(threads.flatMap(({ collection, id }) => documentLinks(collection, id)))
  const { rows } = await latestRows(payload, user, UPDATES)
  return rows.flatMap((note) =>
    isNotificationKind(note.kind) && !(note.link && inThread.has(note.link))
      ? [{ ...note, kind: note.kind }]
      : [],
  )
}

const updateRows = async (
  payload: Payload,
  user: User,
  locale: Locale,
  threads: ItemThread[],
): Promise<UpdateRow[]> => {
  const notes = await updateNotes(
    payload,
    user,
    threads.map(({ collection, documentId }) => ({ collection, id: documentId })),
  )
  return notes.map((note) => ({
    nature: 'update',
    key: `update:${note.id}`,
    kind: note.kind,
    text: noteText(note).detail ?? '',
    ...(note.actor_name
      ? {
          actor: {
            name: note.actor_name,
            ...(note.actor_photo ? { photo: note.actor_photo } : {}),
          },
        }
      : {}),
    at: note.createdAt,
    unread: !note.read_at,
    href: resolveNotificationLink(note, locale),
  }))
}

const asTier = (value: unknown): PublishTier | null =>
  value === 'community' || value === 'public' ? value : null

/** The latest copy of a document: what the review endpoint compares a decision with. */
type LatestCopy = {
  updatedAt: string
  state: ReviewState
  request: ReviewRequest
}

/** The main row of a document: whether the site shows it, at which tier and cycle, and its thread's status. */
type MainRow = {
  id: number
  _status?: 'draft' | 'published' | null
  tier?: string | null
  cycle?: number | { id: number } | null
  thread_status?: ThreadStatus | null
}

/** The latest copy of each document, in one find per collection, picked as `latestVersionOf` picks it. */
const latestCopiesOf = async (
  payload: Payload,
  req: PayloadRequest,
  collection: ReviewedCollection,
  ids: number[],
): Promise<Map<number, LatestCopy>> => {
  const copies = new Map<number, LatestCopy>()
  if (ids.length === 0) return copies
  const { docs } = await payload.findVersions({
    collection,
    where: { latest: { equals: true }, parent: { in: ids } },
    sort: LATEST_VERSION_SORT,
    select: { parent: true, updatedAt: true, version: { review: true } },
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  for (const row of docs as unknown as {
    parent: number | { id: number }
    updatedAt: string
    version: { review?: { status?: ReviewState | null; request?: ReviewRequest | null } | null }
  }[]) {
    const parent = Number(relId(row.parent))
    if (copies.has(parent)) continue
    copies.set(parent, {
      updatedAt: row.updatedAt,
      state: row.version.review?.status ?? 'draft',
      request: row.version.review?.request ?? 'changes',
    })
  }
  return copies
}

/** Whether an owner's Send new version would be accepted in this state (`ownerMove`, `applyReview`). */
const maySendVersion = (collection: ReviewedCollection, copy: LatestCopy, live: boolean) => {
  // The owner moves reach articles and courses only (`ownerMoveAction`).
  if (collection === 'publications') return false
  if (copy.state === 'submitted') return copy.request !== 'removal'
  return live || copy.state === 'draft' || copy.state === 'changes_requested'
}

/**
 * What the viewer may do with an item, from the same rules as the review
 * endpoint: only an admin decides, and an approval's tiers are those of the
 * collection's `tier` field. An approval starts where To review starts it. An
 * owner writes, sends and withdraws.
 */
const decisionFor = ({
  payload,
  collection,
  viewerIsAdmin,
  role,
  requested,
  cycles,
  copy,
  main,
  ownApproval,
  internal,
}: {
  payload: Payload
  collection: ReviewedCollection
  viewerIsAdmin: boolean
  role: 'owner' | 'reviewer' | null
  requested: PublishTier | null
  cycles: { id: string; title: string }[]
  copy: LatestCopy | undefined
  main: MainRow | undefined
  /** The viewer's own initial approval, when they review it. */
  ownApproval: { at: string; version: number } | null
  /** Reads and writes the thread's internal notes (`seesInternalNotes`). */
  internal: boolean
}): DecisionOptions => {
  const owns = role === 'owner'
  const hasTier = payload.collections[collection].config.flattenedFields.some(
    ({ name }) => name === 'tier',
  )
  const tiers: PublishTier[] = viewerIsAdmin && hasTier ? ['community', 'public'] : []
  const live = main?._status === 'published'
  // An article starts at the tier it asks for, a course at the tier it has on the site.
  const start =
    collection === 'courses'
      ? ((live ? asTier(main?.tier) : null) ?? 'public')
      : (requested ?? 'community')
  const cycle = collection === 'courses' && live ? relId(main?.cycle as never) : null
  const waiting =
    copy?.state === 'submitted' ? { updatedAt: copy.updatedAt, request: copy.request } : null
  return {
    canDecide: viewerIsAdmin,
    canSend: owns,
    canWithdraw: owns && collection !== 'publications' && waiting !== null,
    copy: waiting,
    tiers,
    defaultTier: tiers.length > 0 ? start : null,
    cycles: collection === 'courses' && viewerIsAdmin ? cycles : null,
    defaultCycle: cycle == null ? null : String(cycle),
    // A closed thread shows the reviewers of its last round read only.
    canAssignReviewers: viewerIsAdmin && isOpenStatus(main?.thread_status),
    canInitialApprove: !viewerIsAdmin && role === 'reviewer',
    initialApproval: ownApproval,
    canWriteInternalNote: internal,
  }
}

/** One `thread-reviewers` row, as the Inbox reads it. */
type ReviewerRow = {
  user: number | { id: number }
  assigned_at: string
  approved_at?: string | null
  approved_version?: number | null
  ended_at?: string | null
  ended_event_id?: number | null
} & Partial<Record<'article' | 'course' | 'publication', number | { id: number } | null>>

/**
 * The reviewers a thread shows: those of the open round, else those of the
 * round that closed last (the rows that keep the newest closing event).
 */
const roundOf = (rows: ReviewerRow[], main: MainRow | undefined): ReviewerRow[] => {
  if (isOpenStatus(main?.thread_status)) return rows.filter(isActiveReviewer)
  const last = Math.max(-1, ...rows.flatMap((row) => row.ended_event_id ?? []))
  return rows.filter((row) => row.ended_event_id === last)
}

/**
 * The reviewers of a closed round as the events up to its closing one give
 * them: assigned, not taken off, and their initial approval. Each closing
 * event ends the reviewers of its round (`syncThreadStatus`), so an earlier
 * round's reviewers are not in a later one. A former reviewer reads these and
 * never the rows, which a later round changes.
 */
const reviewersAtClose = (events: readonly EventRow[]): ReviewerRow[] => {
  const rows = new Map<number, ReviewerRow>()
  let closed: ReviewerRow[] = []
  for (const event of events) {
    // A status event closes. One with no reviewer to end keeps the round before it, as `roundOf` does.
    if (event.kind === 'status' && rows.size > 0) {
      closed = [...rows.values()]
      rows.clear()
    }
    const account = relIds(event.reviewer)[0]
    if (event.kind !== 'reviewer' || account === undefined) continue
    const row = rows.get(account)
    if (event.reviewer_move === 'assigned')
      rows.set(account, { user: account, assigned_at: event.at })
    else if (event.reviewer_move === 'unassigned') rows.delete(account)
    else if (row && event.reviewer_move === 'initial-approved') {
      rows.set(account, { ...row, approved_at: event.at, approved_version: event.version ?? null })
    }
  }
  return closed
}

/**
 * The newest copy of each closed-round document saved at or before its
 * closing event. Payload stamps a copy it rewrites in place with a new
 * `updatedAt`, so a copy from before the close still holds what it held then.
 * When no such copy is kept, the document shows no title.
 */
const copiesAtClose = async (
  payload: Payload,
  req: PayloadRequest,
  collection: ReviewedCollection,
  rounds: ArchivedThread[],
  locale: Locale,
): Promise<DocRow[]> => {
  if (rounds.length === 0) return []
  const { docs } = await payload.findVersions({
    collection,
    where: {
      or: rounds.map(({ id, endedAt }): Where => ({
        and: [{ parent: { equals: id } }, { updatedAt: { less_than_equal: endedAt } }],
      })),
    },
    sort: LATEST_VERSION_SORT,
    select: { parent: true, version: selectOf(collection) } as never,
    depth: 0,
    pagination: false,
    locale,
    overrideAccess: true,
    req,
  })
  const picked = new Map<number, DocRow>()
  for (const row of docs as unknown as { parent: unknown; version: DocRow }[]) {
    const parent = Number(relId(row.parent as never))
    if (!picked.has(parent)) picked.set(parent, { ...row.version, id: parent })
  }
  return rounds.map(({ id }) => picked.get(id) ?? { id, title: '' })
}

/**
 * The real One Inbox source: the threads the signed-in viewer may read, with
 * what the viewer may do on each. Threads come from `thread-events` under the
 * named read rule (`adminOrThreadParticipants`), so an owner sees only the
 * documents they own now and a reviewer only those assigned to them. One find per table, none per row. A thread payload
 * carries names and no email or account.
 */
export const createPayloadSource = ({
  payload,
  user,
  locale,
  now,
}: {
  payload: Payload
  user: User
  locale: Locale
  now: Date
}): InboxSource => ({
  async load() {
    const req: PayloadRequest = await createLocalReq({ user, locale }, payload)
    const read = { depth: 0, pagination: false, locale, req } as const
    const viewerIsAdmin = isAdminUser(user)
    const person = personOf(user)
    const participation = viewerIsAdmin
      ? null
      : await threadParticipation(payload, req, { account: user.id, person })
    const [viewerName] = person === null ? [] : await personNamesOf(payload, req, [person], locale)
    const side: Side = viewerIsAdmin ? 'admin' : 'owner'
    // An opaque id for each account, new on every load: the client compares ids, it never gets a database id.
    const opaque = new Map<number, string>([[user.id, VIEWER_ACTOR_ID]])
    const identity = (account: number) => {
      if (!opaque.has(account)) opaque.set(account, `person-${opaque.size}`)
      return opaque.get(account)!
    }
    const viewer = {
      id: identity(user.id),
      name: viewerName?.name ?? OWNER_NAME_FALLBACK,
      side,
    }
    const stamp = now.toISOString()

    /** The rows that are not threads. A feed that fails is named, and the other rows still show. */
    const withPlainRows = async (
      threadRows: InboxRow[],
      threads: Record<string, ItemThread>,
    ): Promise<InboxData> => {
      const failed: InboxFeed[] = []
      const feed = async <Row extends InboxRow>(name: InboxFeed, read: () => Promise<Row[]>) => {
        try {
          return await read()
        } catch (error) {
          payload.logger.error({ err: error }, `inbox: the ${name} feed failed`)
          failed.push(name)
          return []
        }
      }
      const [applicants, updates] = await Promise.all([
        feed('applicants', async () => {
          const row = await applicantsRow(payload, req, user, locale)
          return row ? [row] : []
        }),
        feed('updates', () => updateRows(payload, user, locale, Object.values(threads))),
      ])
      return {
        viewer,
        now: stamp,
        rows: [...threadRows, ...applicants, ...updates],
        threads,
        failed,
      }
    }

    // Nothing to read: no thread to take part in. The rule would refuse the find.
    if (participation && !takesPart(participation)) {
      return withPlainRows([], {})
    }

    const { docs: events } = (await payload.find({
      ...read,
      collection: 'thread-events',
      sort: ['at', 'id'],
      user,
      overrideAccess: false,
    })) as unknown as { docs: EventRow[] }
    if (events.length === 0) return withPlainRows([], {})

    const idsOf = (collection: ReviewedCollection) => [
      ...new Set(
        events.flatMap((row) => (docOf(row)?.collection === collection ? docOf(row)!.id : [])),
      ),
    ]
    /**
     * The closed rounds the viewer reviewed and takes no other part in. Of
     * these it reads only what it could read at the closing event: never the
     * document's later drafts, its live row or its reviewers now.
     */
    const closedRoundOf = (target: { collection: ReviewedCollection; id: number }) =>
      participation && roleIn(participation, target) === null
        ? archivedIn(participation, target)
        : null
    const closedOf = (collection: ReviewedCollection) =>
      new Map(
        idsOf(collection).flatMap((id) => {
          const round = closedRoundOf({ collection, id })
          return round ? [[id, round] as const] : []
        }),
      )

    const accounts = accountsOf(events)
    // Review history of the documents in the result only, never the whole table.
    const reviewedWhere: Where = {
      or: REVIEWED.flatMap(({ collection, kind }) =>
        idsOf(collection).length > 0 ? [{ [kind]: { in: idsOf(collection) } }] : [],
      ),
    }
    const [docsByCollection, reads, actorNames, firstMoves, cycles, copies, mains, reviewerRows] =
      await Promise.all([
        Promise.all(
          REVIEWED.map(async ({ collection }) => {
            const closed = closedOf(collection)
            const ids = idsOf(collection).filter((id) => !closed.has(id))
            const [current, frozen] = await Promise.all([
              ids.length === 0
                ? []
                : payload
                    .find({
                      ...read,
                      collection,
                      where: { id: { in: ids } },
                      draft: true,
                      select: selectOf(collection),
                      overrideAccess: true,
                    })
                    .then(({ docs }) => docs as unknown as DocRow[]),
              copiesAtClose(payload, req, collection, [...closed.values()], locale),
            ])
            return [collection, [...current, ...frozen]] as const
          }),
        ),
        payload.find({
          ...read,
          collection: 'thread-reads',
          user,
          overrideAccess: false,
        }),
        accounts.length === 0
          ? new Map<number, string | null>()
          : personNames(payload, req, accounts, locale),
        payload.find({
          ...read,
          collection: 'review-events',
          where: reviewedWhere,
          sort: ['at', 'id'],
          select: { from: true, article: true, course: true, publication: true },
          overrideAccess: true,
        }),
        viewerIsAdmin && idsOf('courses').length > 0
          ? payload.find({
              ...read,
              collection: 'cycles',
              select: { title: true },
              overrideAccess: true,
            })
          : { docs: [] },
        Promise.all(
          REVIEWED.map(
            async ({ collection }) =>
              [
                collection,
                await latestCopiesOf(payload, req, collection, idsOf(collection)),
              ] as const,
          ),
        ).then((entries) => new Map(entries)),
        Promise.all(
          REVIEWED.map(async ({ collection }) => {
            const ids = idsOf(collection)
            if (ids.length === 0) return [collection, new Map<number, MainRow>()] as const
            const { docs } = await payload.find({
              ...read,
              collection,
              where: { id: { in: ids } },
              draft: false,
              select: {
                _status: true,
                thread_status: true,
                ...(collection === 'publications' ? {} : { tier: true }),
                ...(collection === 'courses' ? { cycle: true } : {}),
              } as never,
              overrideAccess: true,
            })
            return [
              collection,
              new Map((docs as unknown as MainRow[]).map((row) => [row.id, row])),
            ] as const
          }),
        ).then((entries) => new Map(entries)),
        payload
          .find({
            ...read,
            collection: 'thread-reviewers',
            where: reviewedWhere,
            sort: ['assigned_at', 'id'],
            overrideAccess: true,
          })
          .then(({ docs }) => docs as unknown as ReviewerRow[]),
      ])
    // A round may close after `participation` was read, and its owner may save a new draft before
    // the reads above. So what was read as a reviewer shows only if the account still reviews it.
    const stillAssigned = participation && (await assignedDocuments(payload, req, user.id))
    const reviewerUsers = await reviewerAccounts(payload, req, [
      ...new Set([
        ...reviewerRows.flatMap((row) => relIds(row.user)),
        ...events.flatMap((row) => relIds(row.reviewer)),
      ]),
    ])
    const reviewersOf = new Map<string, ReviewerRow[]>()
    for (const row of reviewerRows) {
      const target = docOf(row as unknown as EventRow)
      if (!target) continue
      const key = `${target.collection}:${target.id}`
      reviewersOf.set(key, [...(reviewersOf.get(key) ?? []), row])
    }

    const docs = new Map<string, DocRow>(
      docsByCollection.flatMap(([collection, rows]) =>
        rows.map((row) => [`${collection}:${row.id}`, row] as const),
      ),
    )
    const lastRead = new Map<string, string>(
      reads.docs.flatMap((row) => {
        const target = docOf(row as unknown as EventRow)
        const eventId = relId((row as { last_read_event?: unknown }).last_read_event as never)
        return target && eventId != null
          ? [[`${target.collection}:${target.id}`, String(eventId)]]
          : []
      }),
    )
    const firstFrom = new Map<string, string>()
    for (const row of firstMoves.docs as unknown as (EventRow & { from: string })[]) {
      const target = docOf(row)
      if (target && !firstFrom.has(`${target.collection}:${target.id}`)) {
        firstFrom.set(`${target.collection}:${target.id}`, row.from)
      }
    }

    // Every owner and reviewer of every document, read once for their names and cards.
    const ownerIds = [
      ...new Set(
        REVIEWED.flatMap(({ collection, owners }) =>
          (docsByCollection.find(([name]) => name === collection)?.[1] ?? []).flatMap((doc) =>
            relIds(doc[owners]),
          ),
        ),
      ),
    ]
    const reviewerPersonIds = [...reviewerUsers.values()].flatMap(({ person }) => person ?? [])
    const people = new Map(
      (await peopleRows(payload, [...new Set([...ownerIds, ...reviewerPersonIds])], locale)).map(
        (row) => [row.id, row],
      ),
    )
    /** A person as a row of the Inbox names them: their name and what their card shows. */
    const memberOf = (id: number | null) => {
      const row = id === null ? undefined : people.get(id)
      return {
        name: row?.name ?? OWNER_NAME_FALLBACK,
        person: row ? profileOf(row, locale) : null,
      }
    }

    const cycleList = (cycles.docs as { id: number; title?: string | null }[]).map((cycle) => ({
      id: String(cycle.id),
      title: cycle.title ?? '',
    }))

    const grouped = new Map<string, EventRow[]>()
    for (const row of events) {
      const target = docOf(row)
      if (!target) continue
      const key = `${target.collection}:${target.id}`
      grouped.set(key, [...(grouped.get(key) ?? []), row])
    }
    const threads: Record<string, ItemThread> = {}
    const rows: InboxRow[] = []
    for (const [key, group] of grouped) {
      const target = docOf(group[0]!)
      const doc = docs.get(key)
      if (!target || !doc) continue
      const entry = REVIEWED.find(({ collection }) => collection === target.collection)!
      let sends = 0
      const actorOf = (row: EventRow): Actor => {
        const account = relIds(row.actor)[0]
        const name = (account !== undefined ? actorNames.get(account) : null) ?? OWNER_NAME_FALLBACK
        return { id: account === undefined ? 'system' : identity(account), name, side: row.side }
      }
      const eventsOfThread = group.map((row) => {
        if (row.kind === 'change' && (row.source ?? 'owner-send') === 'owner-send') sends += 1
        return eventOf(row, actorOf(row), sends, actorNames)
      })
      const liveAtStart = startedLive(firstFrom.get(key) as never)
      const requested = asTier(doc.requested_tier)
      const owners: ItemOwner[] = relIds(doc[entry.owners]).map((id) => ({
        ...memberOf(id),
        role: reviewerRoleOf({ roles: people.get(id)?.roles ?? [] }),
      }))
      const role = participation ? roleIn(participation, target) : null
      // Left out of this load. The next one shows the round as it closed.
      if (role === 'reviewer' && !stillAssigned![target.collection].includes(target.id)) continue
      const owns = role === 'owner'
      const round = closedRoundOf(target)
      const rowsOfThread = round
        ? reviewersAtClose(group)
        : roundOf(reviewersOf.get(key) ?? [], mains.get(target.collection)?.get(target.id))
      const reviewers: ItemReviewer[] = rowsOfThread.map((row) => {
        const account = relIds(row.user)[0]!
        const reviewer = reviewerUsers.get(account)
        return {
          ...memberOf(reviewer?.person ?? null),
          role: reviewer?.role ?? null,
          account: viewerIsAdmin ? account : null,
          assignedAt: row.assigned_at,
          approvedAt: row.approved_at ?? null,
          approvedVersion: row.approved_version ?? null,
        }
      })
      const own = round ? undefined : rowsOfThread.find((row) => relIds(row.user)[0] === user.id)
      const copy = round ? undefined : copies.get(target.collection)?.get(target.id)
      const main = round ? undefined : mains.get(target.collection)?.get(target.id)
      // One document at a time: an owner has few, and a viewer who owns none pays nothing.
      // A failed read leaves this item without its summary, not the Inbox without its rows.
      const ownerDraft =
        owns && copy && maySendVersion(target.collection, copy, main?._status === 'published')
          ? await unsentParts(req, target.collection, target.id, {
              waiting: copy.state === 'submitted',
            }).catch((error: unknown) => {
              payload.logger.error({ err: error, msg: `Unsent changes of ${key} not read` })
              return 'unavailable' as const
            })
          : null
      const thread: ItemThread = {
        key: reviewKey(target.collection, target.id),
        documentId: target.id,
        type: entry.kind,
        collection: target.collection,
        title: doc.title ?? '',
        owners,
        liveAtStart,
        // The tier before the first event is known only when no approval has changed it since.
        liveTierAtStart:
          liveAtStart && !group.some((row) => row.status === 'published') ? asTier(doc.tier) : null,
        requestedTier: requested,
        links: {
          dashboard:
            viewerIsAdmin || owns ? `/admin/collections/${target.collection}/${target.id}` : null,
          preview:
            round || target.collection === 'publications' || !doc.slug
              ? null
              : previewUrl(target.collection)({ data: doc, locale: { code: locale } }),
          live: null,
        },
        reviewers,
        events: eventsOfThread,
        lastReadEventId: lastRead.get(key) ?? null,
        decision: decisionFor({
          payload,
          collection: target.collection,
          viewerIsAdmin,
          role,
          requested,
          cycles: cycleList,
          copy,
          main,
          ownApproval:
            own?.approved_at && own.approved_version != null
              ? { at: own.approved_at, version: own.approved_version }
              : null,
          internal: seesInternalNotes(participation ?? 'all', target),
        }),
        ownerDraft,
      }
      threads[thread.key] = thread
      rows.push(threadRow(thread, viewer))
    }
    return withPlainRows(rows, threads)
  },
})

const selectOf = (collection: ReviewedCollection) => {
  const owners = REVIEWED.find((entry) => entry.collection === collection)!.owners
  return {
    title: true,
    slug: true,
    [owners]: true,
    ...(collection === 'publications' ? {} : { tier: true }),
    ...(collection === 'articles' ? { requested_tier: true } : {}),
    _status: true,
  } as const
}

/** The person and the highest role of each reviewer account, in one find. */
const reviewerAccounts = async (payload: Payload, req: PayloadRequest, accounts: number[]) => {
  if (accounts.length === 0) return new Map<number, never>()
  const { docs } = await payload.find({
    collection: 'users',
    where: { id: { in: accounts } },
    depth: 0,
    select: { person: true, roles: true },
    pagination: false,
    overrideAccess: true,
    req,
  })
  return new Map(
    docs.map((account) => [
      account.id,
      { person: personOf(account), role: reviewerRoleOf(account) },
    ]),
  )
}

/** The names of people, in `locale`, in one find. */
const personNamesOf = async (
  payload: Payload,
  req: PayloadRequest,
  ids: number[],
  locale: Locale,
): Promise<{ id: number; name: string | null }[]> => {
  if (ids.length === 0) return []
  const where: Where = { id: { in: ids } }
  const { docs } = await payload.find({
    collection: 'people',
    where,
    select: { name: true },
    depth: 0,
    locale,
    pagination: false,
    overrideAccess: true,
    req,
  })
  return docs.map(({ id, name }) => ({ id, name: name ?? null }))
}
