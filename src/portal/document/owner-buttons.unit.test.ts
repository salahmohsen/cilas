import { describe, expect, it } from 'vitest'

import { STATUS_KEYS } from '@/lib/review-status'

import { MOVE_OF, OWNER_BUTTONS, ownerMayEdit } from './owner-buttons'

describe('OWNER_BUTTONS', () => {
  it('has one row per status key', () => {
    expect(Object.keys(OWNER_BUTTONS).sort()).toEqual([...STATUS_KEYS].sort())
  })

  it('offers the moves of the spec', () => {
    expect(OWNER_BUTTONS.submitted).toEqual(['withdraw'])
    expect(OWNER_BUTTONS.published_edits).toEqual(['withdrawChanges'])
    expect(OWNER_BUTTONS.published_removal).toEqual(['withdraw'])
    expect(OWNER_BUTTONS.published).toEqual(['requestRemoval'])
    expect(OWNER_BUTTONS.published_unsent).toEqual(['discard', 'requestRemoval'])
    expect(OWNER_BUTTONS.published_edits_returned).toEqual(['discard'])
    expect(OWNER_BUTTONS.published_edits_declined).toEqual(['discard'])
    expect(OWNER_BUTTONS.published_removal_kept).toEqual(['requestRemoval'])
    for (const key of ['draft', 'changes_requested', 'rejected'] as const) {
      expect(OWNER_BUTTONS[key]).toEqual([])
    }
  })

  it('both withdraw buttons make the withdraw move', () => {
    expect(MOVE_OF.withdraw).toBe('withdraw')
    expect(MOVE_OF.withdrawChanges).toBe('withdraw')
  })

  it('the owner edits everywhere but while an admin holds the document', () => {
    const blocked = STATUS_KEYS.filter((key) => !ownerMayEdit(key))
    expect(blocked.sort()).toEqual(['published_edits', 'published_removal', 'submitted'])
  })
})
