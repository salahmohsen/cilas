import type { Field } from 'payload'

import {
  adminOnlyField,
  adminOrOwnerField,
  adminOrOwnerFieldAdminFilters,
  adminWrites,
  nobody,
} from '@/access'
import type { OwnerField } from '@/lib/reviewed-collections'
import type { ReviewedCollection } from '@/lib/reviewed-fields'
import { THREAD_STATUSES } from '@/lib/thread-state'
import { storedThreadStatus } from '@/lib/thread-write'

/**
 * The review path's fields (src/lib/review-hooks.ts): the status, the
 * editor's note to the owner, and the "Submit for review" button. Owners
 * submit with the button; admins approve, ask for changes or decline here,
 * or approve by publishing.
 */
/** `required` stays on articles, which had it first; elsewhere the default is enough. */
export const reviewFields = (
  noun: string,
  { owners, required = false }: { owners: OwnerField; required?: boolean },
): Field[] => [
  {
    name: 'submit_for_review',
    type: 'ui',
    admin: { components: { Field: '/components/admin/submit-for-review#SubmitForReview' } },
  },
  {
    name: 'review',
    type: 'group',
    // Review state is for admins and the owners of the document, never the public.
    access: { read: adminOrOwnerField(owners) },
    fields: [
      {
        name: 'status',
        type: 'select',
        required,
        defaultValue: 'draft',
        options: [
          { label: 'Draft', value: 'draft' },
          { label: 'Submitted', value: 'submitted' },
          { label: 'Changes requested', value: 'changes_requested' },
          { label: 'Approved', value: 'approved' },
          { label: 'Rejected', value: 'rejected' },
        ],
        admin: {
          description: `Ready? Use “Submit for review”: an admin is emailed, and approves the ${noun}, asks for changes or declines it. Approving publishes it.`,
        },
        // A copy goes through review again.
        hooks: { beforeDuplicate: [() => 'draft'] },
      },
      {
        // Set by the "Submit changes" and "Request removal" buttons on a
        // published document; empty on a first submission. It stays through a
        // decline, so a declined edit and a kept removal differ.
        name: 'request',
        type: 'select',
        // Owners filter their lists on this, as on `status` (KEY_WHERE in
        // src/lib/review-status.ts), so it keeps the group's read rule.
        options: [
          { label: 'Publish changes', value: 'changes' },
          { label: 'Remove from the site', value: 'removal' },
        ],
        hooks: { beforeDuplicate: [() => null] },
        admin: {
          readOnly: true,
          condition: (data) => Boolean(data?.review?.request),
          description: `What the owner asks, or last asked, of the published ${noun}.`,
        },
      },
      adminWrites({
        name: 'review_note',
        type: 'textarea',
        // No live code filters on the note. Only an admin may, so a `like` filter
        // cannot show the note of a document the caller does not own.
        access: { read: adminOrOwnerFieldAdminFilters(owners) },
        hooks: { beforeDuplicate: [() => null] },
        admin: {
          description: `The editor’s note to the owner when asking for changes or declining, e.g. “Shorten the second section.” It goes in the email.`,
        },
      }),
    ],
  },
  {
    // The status the thread's events give, cached so a list needs no event scan. One
    // writer: `keepThreadStatus` (src/lib/thread-write.ts) stores it on the document row
    // without a version. A write through Payload keeps the value stored on the row, not the
    // copy it read, which an older draft may hold.
    name: 'thread_status',
    type: 'select',
    options: [...THREAD_STATUSES],
    index: true,
    // The thread is never public: nobody who may read the document reads or filters on this.
    access: { read: adminOnlyField, create: nobody, update: nobody },
    admin: { hidden: true, readOnly: true },
    hooks: {
      beforeChange: [
        ({ operation, originalDoc, collection, req }) =>
          operation === 'update' && collection && originalDoc?.id !== undefined
            ? storedThreadStatus(req, collection.slug as ReviewedCollection, originalDoc.id)
            : undefined,
      ],
      beforeDuplicate: [() => null],
    },
  },
]
