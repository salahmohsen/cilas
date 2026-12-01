import { describe, expect, it } from 'vitest'

import { REVIEWED_FIELDS } from '@/lib/reviewed-fields'

import ar from '../../../messages/ar.json'
import en from '../../../messages/en.json'
import { DIFF_FIELDS } from './review-diff-view'

describe('the diff labels', () => {
  it.each([
    ['en', en],
    ['ar', ar],
  ])(
    'every reviewed field has a label in %s, in the namespace the diff reads',
    (_locale, messages) => {
      const { review, document } = messages.Portal
      for (const fields of Object.values(REVIEWED_FIELDS))
        for (const field of fields) {
          const labels = DIFF_FIELDS.has(field) ? review.field : document.field
          expect(labels, field).toHaveProperty(field)
        }
    },
  )
})
