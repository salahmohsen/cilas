import type { Payload, TypedUser } from 'payload'
import { describe, expect, it } from 'vitest'

import { countWaitingApplicants, withRetired } from '@/forms/applicants'
import { mediaImage } from '@/lib/media-image'

describe('applicant data projection', () => {
  it('shapes a course cover from its media, with the focal point', () => {
    expect(mediaImage({ url: '/cover.jpg', alt: 'Cover', focalX: 30, focalY: null })).toEqual({
      src: '/cover.jpg',
      alt: 'Cover',
      focalX: 30,
      focalY: null,
    })
    expect(mediaImage(null)).toBeUndefined()
  })
  it("adds the waiting programme applications to an admin's total", async () => {
    const payload = {
      find: async () => ({
        docs: [{ id: 1, choices: [{ course: 7, decision: 'pending' }, { course: 8 }] }],
      }),
      count: async () => ({ totalDocs: 3 }),
    } as unknown as Payload
    const admin = { roles: ['admin'] } as unknown as TypedUser
    expect(await countWaitingApplicants(payload, admin)).toEqual({ total: 5, courses: [7, 8] })
  })
  it('keeps an answer to a removed question as a text question', () => {
    const fields = [{ blockType: 'text', name: 'kept' }]
    const shown = withRetired(fields, [
      { name: 'kept', label: 'Kept' },
      { name: 'removed', label: 'Removed question' },
    ])
    expect(shown).toEqual([
      { blockType: 'text', name: 'kept' },
      { blockType: 'textarea', name: 'removed', label: 'Removed question' },
    ])
  })
})
