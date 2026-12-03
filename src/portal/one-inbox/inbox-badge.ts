import 'server-only'

import { createLocalReq, type Payload } from 'payload'

import { isAdminUser, personOf } from '@/access'
import { waitingApplicantChoices } from '@/forms/applicants'
import { ACTIVE_REVIEWER, takesPart, threadParticipation } from '@/lib/document-owners'
import { relId, relIds } from '@/lib/relation'
import { REVIEWED } from '@/lib/reviewed-collections'
import { isOpenStatus, sendCount, type ThreadStatus } from '@/lib/thread-state'
import type { User } from '@/payload-types'
import { needsCounts, type NeedsCounts } from '@/portal/needs/needs'

import { docOf, updateNotes, type EventRow } from './payload-source'
import { unreadEvents } from './thread-model'

/** The numbers of the portal nav. `inbox` is `null` when it could not be read. */
export type PortalCounts = NeedsCounts & {
  inbox: number | null
  /** An update of the Inbox is unread. Updates never add to `inbox`. */
  inboxUpdatesUnread: boolean
}

/**
 * The number on the Inbox: what `badgeCount` gives for the rows of the page, read without the
 * page. A thread counts once, when it has unread activity for the viewer or while it is open
 * and waits on them: for an admin, a decision; for an active reviewer, an initial approval
 * of the owner's newest send. A former reviewer's thread ends at its closing event, and only
 * counts while that part is unread. The applicants row counts once. Updates never count. The status
 * is the document's own `thread_status`, which the thread writes keep.
 *
 * `updatesUnread`: one of the page's Updates rows is unread. A failed read of it is `false`
 * and leaves the number.
 */
export const inboxBadge = async (
  payload: Payload,
  user: User,
): Promise<{ count: number; updatesUnread: boolean }> => {
  const updatesUnreadBeside = (threads: Parameters<typeof updateNotes>[2]) =>
    updateNotes(payload, user, threads)
      .then((notes) => notes.some((note) => !note.read_at))
      .catch((err: unknown) => {
        payload.logger.error({ err }, 'portal counts: the unread updates read failed')
        return false
      })
  const req = await createLocalReq({ user }, payload)
  const admin = isAdminUser(user)
  const applicants = admin && (await waitingApplicantChoices(payload, user)).length > 0 ? 1 : 0
  const participation = admin
    ? null
    : await threadParticipation(payload, req, { account: user.id, person: personOf(user) })
  // The thread read rule refuses an account that takes part in no thread.
  if (participation && !takesPart(participation)) {
    return { count: applicants, updatesUnread: await updatesUnreadBeside([]) }
  }
  const read = { depth: 0, pagination: false, user, overrideAccess: false, req } as const
  const reviewed = (collection: (typeof REVIEWED)[number]['collection']) =>
    participation?.assigned[collection] ?? []
  const links = { article: true, course: true, publication: true } as const
  // Only a thread the viewer reviews now waits on them; a closed round never does.
  const reviewsNow = REVIEWED.some(({ collection }) => reviewed(collection).length > 0)
  const [events, reads, reviewing] = await Promise.all([
    payload.find({
      ...read,
      collection: 'thread-events',
      sort: ['at', 'id'],
      select: { actor: true, kind: true, source: true, ...links },
    }),
    payload.find({ ...read, collection: 'thread-reads' }),
    reviewsNow
      ? payload.find({
          ...read,
          collection: 'thread-reviewers',
          where: { and: [{ user: { equals: user.id } }, ACTIVE_REVIEWER] },
          select: { approved_version: true, ...links },
        })
      : { docs: [] },
  ])
  type Entry = { id: string; actor: { id: string }; kind: string; source?: string | null }
  const threads = new Map<string, Entry[]>()
  for (const row of events.docs as unknown as EventRow[]) {
    const target = docOf(row)
    if (!target) continue
    const key = `${target.collection}:${target.id}`
    const list = threads.get(key) ?? []
    list.push({
      id: String(row.id),
      actor: { id: String(relIds(row.actor)[0] ?? 'system') },
      kind: row.kind,
      source: row.source,
    })
    threads.set(key, list)
  }
  // The send each thread the viewer reviews was approved at; -1: not approved.
  const approved = new Map<string, number>(
    (reviewing.docs as unknown as (EventRow & { approved_version?: number | null })[]).flatMap(
      (row) => {
        const target = docOf(row)
        return target ? [[`${target.collection}:${target.id}`, row.approved_version ?? -1]] : []
      },
    ),
  )
  const lastRead = new Map<string, string>(
    reads.docs.flatMap((row) => {
      const target = docOf(row as unknown as EventRow)
      const event = relId((row as { last_read_event?: unknown }).last_read_event as never)
      return target && event != null ? [[`${target.collection}:${target.id}`, String(event)]] : []
    }),
  )
  const open = new Set<string>()
  if (admin || approved.size > 0) {
    await Promise.all(
      REVIEWED.map(async ({ collection }) => {
        if (!admin && reviewed(collection).length === 0) return
        const { docs } = await payload.find({
          collection,
          ...(admin ? {} : { where: { id: { in: reviewed(collection) } } }),
          depth: 0,
          pagination: false,
          draft: false,
          select: { thread_status: true } as never,
          overrideAccess: true,
          req,
        })
        for (const doc of docs as unknown as { id: number; thread_status?: ThreadStatus }[]) {
          if (isOpenStatus(doc.thread_status)) open.add(`${collection}:${doc.id}`)
        }
      }),
    )
  }
  const viewer = { id: String(user.id) }
  const waits = (key: string, list: Entry[]) =>
    open.has(key) && (admin || (approved.get(key) ?? Infinity) < sendCount(list))
  const counted = [...threads].filter(
    ([key, list]) =>
      waits(key, list) || unreadEvents(list, lastRead.get(key) ?? null, viewer).length > 0,
  )
  const listed = [...threads.keys()].map((key) => {
    const [collection, id] = key.split(':') as [(typeof REVIEWED)[number]['collection'], string]
    return { collection, id: Number(id) }
  })
  return {
    count: counted.length + applicants,
    updatesUnread: await updatesUnreadBeside(listed),
  }
}

export const portalCounts = async (payload: Payload, user: User): Promise<PortalCounts> => {
  const [needs, badge] = await Promise.all([
    needsCounts(payload, user),
    inboxBadge(payload, user).catch((err: unknown) => {
      payload.logger.error({ err }, 'portal counts: the Inbox count failed')
      return null
    }),
  ])
  return {
    ...needs,
    inbox: badge?.count ?? null,
    inboxUpdatesUnread: badge?.updatesUnread ?? false,
  }
}
