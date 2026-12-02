import 'server-only'

import { createLocalReq, type Payload } from 'payload'

import { isAdminUser, personOf } from '@/access'
import { waitingApplicantChoices } from '@/forms/applicants'
import { ownedDocuments } from '@/lib/document-owners'
import { relId, relIds } from '@/lib/relation'
import { REVIEWED } from '@/lib/reviewed-collections'
import { isOpenStatus, type ThreadStatus } from '@/lib/thread-state'
import type { User } from '@/payload-types'
import { needsCounts, type NeedsCounts } from '@/portal/needs/needs'

import { docOf, type EventRow } from './payload-source'
import { unreadEvents } from './thread-model'

/** The numbers of the portal nav. `inbox` is `null` when it could not be read. */
export type PortalCounts = NeedsCounts & { inbox: number | null }

/**
 * The number on the Inbox: what `badgeCount` gives for the rows of the page, read without the
 * page. A thread counts once, when it has unread activity for the viewer or, for an admin,
 * while it is open. The applicants row counts once. Updates never count. The status is the
 * document's own `thread_status`, which the thread writes keep.
 */
export const inboxBadge = async (payload: Payload, user: User): Promise<number> => {
  const req = await createLocalReq({ user }, payload)
  const admin = isAdminUser(user)
  const applicants = admin && (await waitingApplicantChoices(payload, user)).length > 0 ? 1 : 0
  if (!admin) {
    const person = personOf(user)
    const owned = person === null ? null : await ownedDocuments(payload, req, person)
    // The thread read rule refuses an owner of nothing.
    if (!REVIEWED.some(({ collection }) => owned?.[collection].length)) return applicants
  }
  const read = { depth: 0, pagination: false, user, overrideAccess: false, req } as const
  const links = { article: true, course: true, publication: true } as const
  const [events, reads] = await Promise.all([
    payload.find({
      ...read,
      collection: 'thread-events',
      sort: ['at', 'id'],
      select: { actor: true, ...links },
    }),
    payload.find({ ...read, collection: 'thread-reads' }),
  ])
  const threads = new Map<string, { id: string; actor: { id: string } }[]>()
  for (const row of events.docs as unknown as EventRow[]) {
    const target = docOf(row)
    if (!target) continue
    const key = `${target.collection}:${target.id}`
    const list = threads.get(key) ?? []
    list.push({ id: String(row.id), actor: { id: String(relIds(row.actor)[0] ?? 'system') } })
    threads.set(key, list)
  }
  const lastRead = new Map<string, string>(
    reads.docs.flatMap((row) => {
      const target = docOf(row as unknown as EventRow)
      const event = relId((row as { last_read_event?: unknown }).last_read_event as never)
      return target && event != null ? [[`${target.collection}:${target.id}`, String(event)]] : []
    }),
  )
  const open = new Set<string>()
  if (admin) {
    await Promise.all(
      REVIEWED.map(async ({ collection }) => {
        const { docs } = await payload.find({
          collection,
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
  const counted = [...threads].filter(
    ([key, list]) =>
      open.has(key) || unreadEvents(list, lastRead.get(key) ?? null, viewer).length > 0,
  )
  return counted.length + applicants
}

export const portalCounts = async (payload: Payload, user: User): Promise<PortalCounts> => {
  const [needs, inbox] = await Promise.all([
    needsCounts(payload, user),
    inboxBadge(payload, user).catch((err: unknown) => {
      payload.logger.error({ err }, 'portal counts: the Inbox count failed')
      return null
    }),
  ])
  return { ...needs, inbox }
}
