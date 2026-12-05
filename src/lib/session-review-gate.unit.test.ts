import { describe, expect, it } from 'vitest'

import type { Reader } from '@/lib/reader'

import { mayPreviewSessionReview } from './session-review-gate'

const reader = (...roles: string[]) => ({ id: 1, roles }) as unknown as Reader

describe('who sees the session review preview', () => {
  it('an admin, where the flag is "1"', () => {
    expect(mayPreviewSessionReview(reader('admin'), '1')).toBe(true)
  })

  it('nobody where the flag is not set, as in production', () => {
    for (const flag of [undefined, '', '0', 'true'])
      expect(mayPreviewSessionReview(reader('admin'), flag)).toBe(false)
  })

  it('no fellow, member or visitor, even with the flag', () => {
    for (const who of [reader('fellow'), reader('member'), null])
      expect(mayPreviewSessionReview(who, '1')).toBe(false)
  })
})
