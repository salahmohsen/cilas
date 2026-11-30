import type { OwnerMove } from '@/lib/owner-moves'
import type { StatusKey } from '@/lib/review-status'

export type OwnerButton = 'withdraw' | 'withdrawChanges' | 'requestRemoval' | 'discard'

/** The owner moves each state offers, in the order the buttons stand. */
export const OWNER_BUTTONS: Record<StatusKey, OwnerButton[]> = {
  draft: [],
  submitted: ['withdraw'],
  changes_requested: [],
  rejected: [],
  published: ['requestRemoval'],
  published_unsent: ['discard', 'requestRemoval'],
  published_edits: ['withdrawChanges'],
  published_removal: ['withdraw'],
  published_edits_returned: ['discard'],
  published_edits_declined: ['discard'],
  published_removal_kept: ['requestRemoval'],
}

/** What each button asks `ownerMove` to do: both withdraws are one move. */
export const MOVE_OF: Record<OwnerButton, Exclude<OwnerMove['move'], 'restore'>> = {
  withdraw: 'withdraw',
  withdrawChanges: 'withdraw',
  requestRemoval: 'requestRemoval',
  discard: 'discard',
}

/** Where the owner cannot edit: the document waits with an admin. */
const WAITING: readonly StatusKey[] = ['submitted', 'published_edits', 'published_removal']

/** Whether the owner may open the editor from this state. */
export const ownerMayEdit = (key: StatusKey): boolean => !WAITING.includes(key)
