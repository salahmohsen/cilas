import type { CollectionConfig } from 'payload'

import { adminOrThreadParticipants, nobody } from '@/access'
import { REVIEWED } from '@/lib/reviewed-collections'
import {
  approveEndpoint,
  assignEndpoint,
  candidatesEndpoint,
  unassignEndpoint,
} from '@/lib/thread-reviewers'

/**
 * The accounts an admin asked to review a document: one row per account and
 * document. While the thread is open a reviewer reads the document's draft,
 * its versions and its thread, writes in the thread and gives an initial
 * approval; only an admin decides. When the thread closes the row ends
 * (`ended_at`, `ended_event_id`: the closing event), and the former reviewer
 * reads the thread up to that event, and nothing else (src/lib/document-owners.ts).
 * The writes are the endpoints in src/lib/thread-reviewers.ts and the status
 * sync, so REST create, update and delete are `nobody`, admins too. Reading
 * follows the thread's rule. Never public, never in search.
 */
export const ThreadReviewers: CollectionConfig = {
  slug: 'thread-reviewers',
  admin: { hidden: true },
  timestamps: false,
  access: { read: adminOrThreadParticipants, create: nobody, update: nobody, delete: nobody },
  endpoints: [candidatesEndpoint, assignEndpoint, unassignEndpoint, approveEndpoint],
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
    { name: 'assigned_by', type: 'relationship', relationTo: 'users' },
    { name: 'assigned_at', type: 'date', required: true },
    // The newest send of the owner when the reviewer approved it (`sendCount`).
    { name: 'approved_at', type: 'date' },
    { name: 'approved_version', type: 'number' },
    // The closing event of the round: both empty while the thread is open.
    { name: 'ended_at', type: 'date' },
    { name: 'ended_event_id', type: 'number' },
  ],
}
