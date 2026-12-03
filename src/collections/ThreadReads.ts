import type { Access, CollectionConfig } from 'payload'

import { nobody } from '@/access'
import { REVIEWED } from '@/lib/reviewed-collections'
import { markEndpoint } from '@/lib/thread-endpoints'

/** The rows of the signed-in account. No account matches none. */
const ownThreadReads: Access = ({ req }) => (req.user ? { user: { equals: req.user.id } } : false)

/**
 * Where an account stopped reading a thread: one row per account and document,
 * the last event it read. Unread is the entries by other people after it. An
 * account reads and deletes only its own rows. The one write is `POST
 * /api/thread-reads/mark` (src/lib/thread-endpoints.ts), an upsert that never
 * moves a row back. Never public, never in search.
 */
export const ThreadReads: CollectionConfig = {
  slug: 'thread-reads',
  admin: { hidden: true },
  timestamps: false,
  access: {
    read: ownThreadReads,
    create: nobody,
    update: nobody,
    delete: ownThreadReads,
  },
  endpoints: [markEndpoint],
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
