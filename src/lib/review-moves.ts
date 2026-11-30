import * as z from 'zod'

import type { ReviewedCollection } from './reviewed-fields'
import type { ReviewRequest } from './review'

const TARGETS = ['approved', 'changes_requested', 'rejected', 'draft'] as const
export type ReviewTo = (typeof TARGETS)[number]

/** What the owner asked. A stored `review.request` of null means `changes`. */
export type Asked = ReviewRequest

type Rule = { note: 'optional' | 'required' }

/** The only decisions an admin sends to the review endpoint. */
export const MOVES: Record<Asked, Partial<Record<ReviewTo, Rule>>> = {
  changes: {
    approved: { note: 'optional' },
    changes_requested: { note: 'required' },
    rejected: { note: 'required' },
  },
  removal: { draft: { note: 'optional' }, rejected: { note: 'required' } },
}

export type ReviewCommit = {
  to: ReviewTo
  note: string | null
  tier: 'community' | 'public' | null
  cycle: number | null
  updatedAt: string
}

type Field = keyof ReviewCommit
type MoveCheck = { ok: true } | { ok: false; field: 'to' | 'note' | 'cycle'; message: string }

const MESSAGES: Record<Field, string> = {
  to: 'That decision is not available.',
  note: 'The note must be text of at most 4000 characters.',
  tier: 'The tier must be community or public.',
  cycle: 'The cycle must be a cycle id.',
  updatedAt: 'The version time must be an ISO date.',
}

const schema = z.object({
  to: z.enum(TARGETS),
  note: z
    .string()
    .trim()
    .max(4000)
    .nullish()
    .transform((note) => note || null),
  tier: z
    .enum(['community', 'public'])
    .nullish()
    .transform((tier) => tier ?? null),
  cycle: z
    .int()
    .positive()
    .nullish()
    .transform((cycle) => cycle ?? null),
  updatedAt: z.iso.datetime({ offset: true }),
})

/** The body of a decision. Unknown keys are dropped, so only these reach the write. */
export const parseCommit = (
  raw: unknown,
): { ok: true; commit: ReviewCommit } | { ok: false; field: Field; message: string } => {
  const parsed = schema.safeParse(raw)
  if (parsed.success) return { ok: true, commit: parsed.data }
  const field = (parsed.error.issues[0]?.path[0] ?? 'to') as Field
  return { ok: false, field, message: MESSAGES[field] }
}

export const checkMove = (
  asked: Asked,
  commit: ReviewCommit,
  collection: ReviewedCollection,
): MoveCheck => {
  const rule = MOVES[asked][commit.to]
  if (!rule) return { ok: false, field: 'to', message: MESSAGES.to }
  if (rule.note === 'required' && !commit.note) {
    return { ok: false, field: 'note', message: 'Write a note to the owner.' }
  }
  if (commit.to === 'approved' && collection === 'courses' && commit.cycle === null) {
    return { ok: false, field: 'cycle', message: 'Choose the cycle of the course.' }
  }
  return { ok: true }
}
