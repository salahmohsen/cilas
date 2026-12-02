import type { CollectionAfterChangeHook, PayloadRequest } from 'payload'

import { ADMIN_ROLES } from '@/access'
import { routing } from '@/i18n/routing'
import { reviewerAccounts, threadDocumentOf, type ThreadDocument } from '@/lib/document-owners'
import { LATEST_VERSION_SORT } from '@/lib/latest-version'
import { relId, relIds } from '@/lib/relation'
import { personNames } from '@/lib/review-history'
import { OWNER_FIELD } from '@/lib/reviewed-collections'
import type { ThreadVisibility } from '@/lib/thread-state'
import type { ThreadEvent } from '@/payload-types'

import type { LiveThreadEvent, ThreadWire } from './events'
import { MAX_PAYLOAD, fits, originOf, sendInTransaction } from './send'

/** A text longer than this is cut on the stream; the tab reads the whole event. */
export const LIVE_TEXT_MAX = 280

const cut = (text: string | null | undefined) => text?.slice(0, LIVE_TEXT_MAX) ?? undefined

const isCut = (text: string | null | undefined) => (text?.length ?? 0) > LIVE_TEXT_MAX

/**
 * Every account that may read an event of a document's thread, the same
 * people as the read rule (`threadEventReaders`): all admins, the accounts of
 * the people on the document's latest version, and its assigned reviewers.
 * Only a `public` event reaches the owners: an `internal` note (or one with
 * no visibility, which the read rule hides too) goes to admins and reviewers.
 * Three finds, whatever their number.
 */
export const threadRecipients = async (
  req: PayloadRequest,
  { collection, kind, id }: ThreadDocument,
  visibility: ThreadVisibility | null = 'public',
): Promise<number[]> => {
  const [latest, reviewers] = await Promise.all([
    visibility !== 'public'
      ? null
      : // The adapter, not `payload.findVersions`: no access or version hook runs on each publish.
        req.payload.db.findVersions({
          collection,
          where: { parent: { equals: id }, latest: { equals: true } },
          sort: LATEST_VERSION_SORT,
          limit: 1,
          pagination: false,
          req,
        }),
    reviewerAccounts(req.payload, req, { kind, id }),
  ])
  const version = latest?.docs[0]?.version as unknown as Record<string, unknown> | undefined
  const people = relIds(version?.[OWNER_FIELD[collection]])
  const { docs } = await req.payload.find({
    collection: 'users',
    where: {
      or: [
        { roles: { in: ADMIN_ROLES } },
        ...(people.length > 0 ? [{ person: { in: people } }] : []),
        ...(reviewers.length > 0 ? [{ id: { in: reviewers } }] : []),
      ],
    },
    select: {},
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  return docs.map(({ id: account }) => account)
}

/** The stream's copy of an event: short texts, no parts. */
export const liveEventOf = (
  row: ThreadEvent,
  actorName: string | null,
  reviewerName: string | null,
): LiveThreadEvent => {
  const body = cut(row.body)
  const note = cut(row.note)
  return {
    id: row.id,
    at: row.at,
    kind: row.kind,
    side: row.side,
    ...(row.visibility === 'internal' ? { visibility: 'internal' as const } : {}),
    actorName,
    ...(body !== undefined ? { body } : {}),
    ...(row.status ? { status: row.status } : {}),
    ...(row.tier ? { tier: row.tier } : {}),
    ...(note !== undefined ? { note } : {}),
    ...(row.source ? { source: row.source } : {}),
    ...(row.reviewer_move
      ? {
          reviewerMove: row.reviewer_move,
          reviewerName,
          ...(row.version != null ? { version: row.version } : {}),
        }
      : {}),
    whole: row.kind !== 'change' && !isCut(row.body) && !isCut(row.note),
  }
}

/**
 * The NOTIFY texts of a thread event, each under the limit: one when it fits.
 * Else the event stays out when it alone passes the limit, and the
 * recipients are split over as many texts as they need.
 */
export const threadWireTexts = (wire: ThreadWire): string[] => {
  const whole = JSON.stringify(wire)
  if (fits(whole)) return [whole]
  const bare = (shell: ThreadWire) => JSON.stringify({ ...shell, recipients: [] })
  const shell = fits(bare(wire)) ? wire : { ...wire, event: undefined }
  const room = MAX_PAYLOAD - Buffer.byteLength(bare(shell))
  const groups: number[][] = [[]]
  let used = 0
  for (const account of wire.recipients) {
    // The id's digits and its comma.
    const cost = String(account).length + 1
    if (used + cost > room && groups.at(-1)!.length > 0) {
      groups.push([])
      used = 0
    }
    groups.at(-1)!.push(account)
    used += cost
  }
  return groups.map((recipients) => JSON.stringify({ ...shell, recipients }))
}

/**
 * Tells every account that may read the thread about a new or changed event:
 * one NOTIFY with the list of recipients (more for a long list), sent in the write's transaction, so
 * it reaches the tabs on commit and never on rollback (`sendInTransaction`).
 * Every write of a thread event (a message, a change, a status, an updated
 * dashboard edit) goes through Payload, so this one hook sees them all.
 */
export const publishThreadEvent: CollectionAfterChangeHook<ThreadEvent> = async ({ doc, req }) => {
  const document = threadDocumentOf(doc as unknown as Record<string, unknown>)
  if (!document) return doc
  const actor: unknown = relId(doc.actor as never)
  const account = typeof actor === 'number' ? actor : null
  const subject: unknown = relId(doc.reviewer as never)
  const reviewer = typeof subject === 'number' ? subject : null
  const named = [account, reviewer].flatMap((id) => (id === null ? [] : [id]))
  const [recipients, names] = await Promise.all([
    threadRecipients(req, document, doc.visibility ?? null),
    named.length === 0
      ? new Map<number, string | null>()
      : personNames(req.payload, req, named, routing.defaultLocale),
  ])
  if (recipients.length === 0) return doc
  const texts = threadWireTexts({
    stream: 'thread',
    recipients,
    actor: account,
    origin: await originOf(req),
    collection: document.collection,
    document: document.id,
    event: liveEventOf(
      doc,
      account === null ? null : (names.get(account) ?? null),
      reviewer === null ? null : (names.get(reviewer) ?? null),
    ),
  })
  for (const text of texts) await sendInTransaction(req, text, `Live thread event ${doc.id}`)
  return doc
}
