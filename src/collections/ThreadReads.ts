import { APIError } from 'payload'
import type {
  Access,
  CollectionBeforeChangeHook,
  CollectionBeforeValidateHook,
  CollectionConfig,
} from 'payload'

import { isAdminUser, isAuthenticated, personOf } from '@/access'
import { ownedDocuments } from '@/lib/document-owners'
import { relId } from '@/lib/relation'
import { REVIEWED } from '@/lib/reviewed-collections'

/** The rows of the signed-in account. No account matches none. */
const ownThreadReads: Access = ({ req }) => (req.user ? { user: { equals: req.user.id } } : false)

type Row = Record<string, unknown>

/** The row is the signer's own, whatever the body says. */
const setOwnUser: CollectionBeforeValidateHook = ({ data, req }) =>
  req.user ? { ...data, user: req.user.id } : data

/** A row names a document the signer may read, and a last event that belongs to it. */
const onReadableThread: CollectionBeforeChangeHook = async ({ data, originalDoc, req }) => {
  if (!req.user) return data
  const row: Row = { ...(originalDoc as Row | undefined), ...(data as Row) }
  const document = REVIEWED.find(({ kind }) => relId(row[kind] as never) != null)
  if (!document) throw new APIError('A read marker names one document.', 400)
  const id = Number(relId(row[document.kind] as never))
  if (!isAdminUser(req.user)) {
    const person = personOf(req.user)
    const owned = person === null ? null : await ownedDocuments(req.payload, req, person)
    if (!owned?.[document.collection].includes(id)) throw new APIError('Not allowed.', 403)
  }
  const eventId = relId(row.last_read_event as never)
  if (eventId != null) {
    const event = await req.payload.findByID({
      collection: 'thread-events',
      id: eventId,
      depth: 0,
      disableErrors: true,
      overrideAccess: true,
      req,
    })
    if (!event || Number(relId(event[document.kind] as never)) !== id) {
      throw new APIError('That event is not in this thread.', 400)
    }
  }
  return data
}

/**
 * Where an account stopped reading a thread: one row per account and document,
 * the last event it read. Unread is the entries by other people after it. An
 * account reads and writes only its own rows. Never public, never in search.
 */
export const ThreadReads: CollectionConfig = {
  slug: 'thread-reads',
  admin: { hidden: true },
  timestamps: false,
  access: {
    read: ownThreadReads,
    create: isAuthenticated,
    update: ownThreadReads,
    delete: ownThreadReads,
  },
  hooks: { beforeValidate: [setOwnUser], beforeChange: [onReadableThread] },
  // A CHECK in the migration makes exactly one document column set.
  indexes: REVIEWED.map(({ kind }) => ({ fields: ['user', kind], unique: true })),
  fields: [
    { name: 'user', type: 'relationship', relationTo: 'users', required: true, index: true },
    ...REVIEWED.map(({ collection, kind }) => ({
      name: kind,
      type: 'relationship' as const,
      relationTo: collection,
      index: true,
    })),
    { name: 'last_read_event', type: 'relationship', relationTo: 'thread-events' },
  ],
}
