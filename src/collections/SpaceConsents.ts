import type { CollectionConfig } from 'payload'

import { adminOrOwnAccountRows, nobody, isAdmin } from '@/access'

/**
 * One row per account per notice version (spec §9): before a member's first
 * post in any space. Written by the action that records the acceptance;
 * read there too. Restoring history: admins.
 *
 * The row is the proof of consent, so it outlives its account, as the posts
 * it allowed do: deleting the account empties `account`, and `person` still
 * says who accepted. `person` is optional: an admin account may have none.
 * It has no unique index, so a person's next account can accept again.
 */
export const SpaceConsents: CollectionConfig = {
  slug: 'space-consents',
  labels: { singular: 'Consent', plural: 'Consents' },
  access: {
    read: adminOrOwnAccountRows,
    create: nobody, // the action writes it with overrideAccess
    update: nobody,
    delete: isAdmin,
  },
  admin: { hidden: true },
  fields: [
    {
      name: 'account',
      type: 'relationship',
      relationTo: 'users',
      index: true,
      access: { update: nobody },
    },
    {
      name: 'person',
      type: 'relationship',
      relationTo: 'people',
      index: true,
      access: { update: nobody },
    },
    { name: 'version', type: 'number', required: true },
    { name: 'accepted_at', type: 'date', required: true },
  ],
  indexes: [{ fields: ['account', 'version'], unique: true }],
}
