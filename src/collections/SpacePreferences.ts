import type { CollectionConfig } from 'payload'

import { nobody, ownAccountRows, signedInOwnAccountRows } from '@/access'
import { DEFAULT_DIGEST } from '@/lib/space-email-prefs'

/**
 * One row per account (spec §8): the digest choice, weekly by default (an
 * account with no row counts as weekly), the account-wide stop for every
 * space email, and when the last digest was claimed. The sender is
 * src/lib/space-digest.ts; it creates the row on a first digest.
 */
export const SpacePreferences: CollectionConfig = {
  slug: 'space-preferences',
  labels: { singular: 'Preference', plural: 'Preferences' },
  access: {
    read: ownAccountRows,
    // A Where is ignored on create, so REST could write rows for any account;
    // spaces-write creates them with overrideAccess.
    create: nobody,
    update: signedInOwnAccountRows,
    delete: nobody,
  },
  admin: { hidden: true },
  fields: [
    {
      name: 'account',
      type: 'relationship',
      relationTo: 'users',
      required: true,
      index: true,
      access: { update: nobody },
    },
    {
      name: 'digest',
      label: 'Email digest',
      type: 'select',
      required: true,
      defaultValue: DEFAULT_DIGEST,
      options: [
        { label: 'Daily at 16:00 Cairo', value: 'daily' },
        { label: 'Weekly, Sunday at 16:00 Cairo', value: 'weekly' },
        { label: 'Off', value: 'off' },
      ],
    },
    {
      // Stops digests and announcement emails for every space at once. The
      // digest choice above stays, so turning email back on restores it.
      name: 'stop_all_email',
      label: 'Stop all space email',
      type: 'checkbox',
      defaultValue: false,
    },
    {
      // The language the member last saved here; the digest follows it. Only a save by the
      // member writes it, so the first-steps checklist reads it as "the member saved".
      name: 'locale',
      type: 'select',
      options: [
        { label: 'English', value: 'en' },
        { label: 'Arabic', value: 'ar' },
      ],
    },
    {
      // Claimed before a digest is sent, so a retry or an overlapping run
      // cannot send it twice. The digest job writes it with SQL
      // (src/lib/space-digest.ts), past field access; the owner's update
      // stays open for the other fields.
      name: 'digest_sent_at',
      type: 'date',
      access: { update: nobody },
      admin: { readOnly: true },
    },
  ],
  indexes: [{ fields: ['account'], unique: true }],
}
