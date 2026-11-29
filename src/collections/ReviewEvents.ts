import type { CollectionConfig } from 'payload'

import { isAdmin, nobody } from '@/access'
import { REVIEW_REQUESTS, REVIEW_STATES } from '@/lib/review'
import { REVIEWED } from '@/lib/reviewed-collections'

export const ReviewEvents: CollectionConfig = {
  slug: 'review-events',
  admin: { hidden: true },
  timestamps: false,
  access: { read: isAdmin, create: nobody, update: nobody, delete: nobody },
  fields: [
    // Exactly one of these is set (a CHECK in the migration). Each is a foreign key
    // that cascades (src/lib/foreign-keys.ts), so a document's history goes with it.
    ...REVIEWED.map(({ collection, kind }) => ({
      name: kind,
      type: 'relationship' as const,
      relationTo: collection,
      index: true,
    })),
    { name: 'version', type: 'number' },
    { name: 'from', type: 'select', options: [...REVIEW_STATES], required: true },
    { name: 'to', type: 'select', options: [...REVIEW_STATES], required: true },
    { name: 'request', type: 'select', options: [...REVIEW_REQUESTS] },
    { name: 'note', type: 'textarea' },
    { name: 'actor', type: 'relationship', relationTo: 'users' },
    { name: 'at', type: 'date', required: true },
  ],
}
