import type { ReviewedCollection } from '@/lib/reviewed-fields'

/** The pending item of a decision: one per document. */
export const reviewKey = (collection: ReviewedCollection, id: number) =>
  `review:${collection}:${id}`
