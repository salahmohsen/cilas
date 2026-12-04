import { describe, expect, it } from 'vitest'

import type { Applicant } from '@/forms/applicants'

import { reviewOf } from './applicant-review'

const amountsShown = (amount: number | null) => {
  const choice = { course: 1, amount, contribution: { options: [{ amount: 500 }] }, answers: [] }
  const review = reviewOf({ choices: [choice], answers: [] } as unknown as Applicant)
  return review.application?.courses[0]?.contribution?.options?.map((o) => o.amount)
}

describe('review of a saved application', () => {
  it('keeps a saved amount that the course no longer offers', () => {
    expect(amountsShown(900)).toEqual([500, 900])
  })
  it('adds nothing for an offered amount or for none', () => {
    expect(amountsShown(500)).toEqual([500])
    expect(amountsShown(null)).toEqual([500])
  })
})
