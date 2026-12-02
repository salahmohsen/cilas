import type { CollectionConfig } from 'payload'

import { adminOrThreadParticipants, nobody } from '@/access'
import { publishThreadEvent } from '@/lib/realtime/thread-publish'
import { REVIEWED } from '@/lib/reviewed-collections'
import { messageEndpoint } from '@/lib/thread-endpoints'
import {
  CHANGE_SOURCES,
  REVIEWER_MOVES,
  STATUS_OUTCOMES,
  THREAD_KINDS,
  THREAD_SIDES,
} from '@/lib/thread-state'

/**
 * One event of a review thread (src/lib/thread-state.ts). Only server code
 * writes one: the review hooks, and `POST /api/thread-events/message`
 * (src/lib/thread-endpoints.ts), which makes a message for an admin, an
 * owner or an assigned reviewer, and the reviewer endpoints
 * (src/lib/thread-reviewers.ts). So REST create, update and delete are
 * `nobody`, admins too. Reading follows `adminOrThreadParticipants`. Never
 * public, never in search, the sitemap or an export.
 */
export const ThreadEvents: CollectionConfig = {
  slug: 'thread-events',
  admin: { hidden: true },
  timestamps: false,
  access: { read: adminOrThreadParticipants, create: nobody, update: nobody, delete: nobody },
  endpoints: [messageEndpoint],
  // Each new or changed event goes live to the tabs of its readers.
  hooks: { afterChange: [publishThreadEvent] },
  fields: [
    // Exactly one of these is set (a CHECK in the migration). Each is a foreign key
    // that cascades (src/lib/foreign-keys.ts), so a document's thread goes with it.
    ...REVIEWED.map(({ collection, kind }) => ({
      name: kind,
      type: 'relationship' as const,
      relationTo: collection,
      index: true,
    })),
    { name: 'at', type: 'date', required: true },
    { name: 'actor', type: 'relationship', relationTo: 'users' },
    // The server sets the side from the move, never from the client.
    { name: 'side', type: 'select', options: [...THREAD_SIDES], required: true },
    { name: 'kind', type: 'select', options: [...THREAD_KINDS], required: true },
    { name: 'body', type: 'textarea' },
    { name: 'status', type: 'select', options: [...STATUS_OUTCOMES] },
    { name: 'tier', type: 'select', options: ['community', 'public'] },
    { name: 'note', type: 'textarea' },
    { name: 'source', type: 'select', options: [...CHANGE_SOURCES] },
    { name: 'version', type: 'number' },
    { name: 'parts', type: 'json' },
    { name: 'payload_version', type: 'number' },
    // A `reviewer` event: what happened, and to whom. `version` holds the send an initial approval names.
    { name: 'reviewer_move', type: 'select', options: [...REVIEWER_MOVES] },
    { name: 'reviewer', type: 'relationship', relationTo: 'users' },
  ],
}
