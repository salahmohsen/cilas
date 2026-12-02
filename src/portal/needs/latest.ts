import type { Payload } from 'payload'

import type { StoredNotification } from '@/lib/realtime/events'
import { isRoomHref } from '@/lib/space-ref'
import { spacesOff } from '@/lib/spaces'
import type { User } from '@/payload-types'

/**
 * The newest notification rows of the reader, newest first. A gated read: the
 * collection's read access is the recipient's own rows, so no other reader's row comes back.
 * With spaces off, a row that would open a space page keeps its text and loses its link.
 */
export const latestRows = async (payload: Payload, user: User, limit: number) => {
  const found = await payload.find({
    collection: 'notifications',
    where: { recipient: { equals: user.id } },
    sort: ['-createdAt', '-id'],
    limit,
    depth: 0,
    select: {
      kind: true,
      title: true,
      description: true,
      link: true,
      read_at: true,
      actor_name: true,
      actor_photo: true,
      createdAt: true,
    },
    user,
    overrideAccess: false,
  })
  const rows = found.docs as unknown as StoredNotification[]
  const off = await spacesOff(payload)
  return {
    rows: off
      ? rows.map((row) => (row.link && isRoomHref(row.link) ? { ...row, link: null } : row))
      : rows,
    hasNextPage: found.hasNextPage,
  }
}
