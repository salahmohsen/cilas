import { relId } from '@/lib/relation'
import type { CollectionAfterChangeHook, CollectionAfterDeleteHook, PayloadRequest } from 'payload'

import { sendPushForNotification } from '@/lib/push/send'

import type { NotificationEvent, StoredNotification } from './events'
import { fits, originOf, sendInTransaction } from './send'

const idOf = (value: unknown): number | undefined => {
  const id = relId(value)
  return typeof id === 'number' ? id : undefined
}

/** Sends the event on commit (`sendInTransaction`); too big, without the row. */
const publish = async (req: PayloadRequest, event: NotificationEvent) => {
  const whole = JSON.stringify(event)
  const payload = fits(whole) ? whole : JSON.stringify({ ...event, doc: undefined })
  await sendInTransaction(req, payload, `Live notification ${event.id}`)
}

/** What a bell shows of a row: a change to any of it is sent. */
const SHOWN = [
  'kind',
  'title',
  'description',
  'link',
  'read_at',
  'actor_name',
  'actor_photo',
  'createdAt',
] as const satisfies readonly (keyof StoredNotification)[]

/** A new row, or a change to what a bell shows of it (a newer note on the same item, a read). */
export const publishChange: CollectionAfterChangeHook = async ({
  doc,
  previousDoc,
  operation,
  req,
}) => {
  if (operation === 'update' && SHOWN.every((field) => previousDoc?.[field] === doc[field])) {
    return doc
  }
  const recipient = idOf(doc.recipient)
  if (recipient === undefined) return doc
  const row = doc as StoredNotification
  await publish(req, {
    op: operation === 'create' ? 'created' : 'updated',
    id: row.id,
    recipient,
    origin: await originOf(req),
    doc: {
      id: row.id,
      kind: row.kind,
      title: row.title,
      description: row.description,
      link: row.link,
      read_at: row.read_at,
      actor_name: row.actor_name,
      actor_photo: row.actor_photo,
      createdAt: row.createdAt,
    },
  })
  // Phones and other devices hear of it too. Not awaited: the write must not
  // wait for a push service, and a failed push is logged inside.
  if (operation === 'create') {
    void sendPushForNotification(req.payload, {
      id: row.id,
      recipient,
      kind: row.kind,
      description: row.description,
      link: row.link,
    })
  }
  return doc
}

export const publishDelete: CollectionAfterDeleteHook = async ({ doc, req }) => {
  const recipient = idOf(doc.recipient)
  if (recipient === undefined) return doc
  await publish(req, {
    op: 'deleted',
    id: doc.id as number,
    recipient,
    origin: await originOf(req),
  })
  return doc
}
