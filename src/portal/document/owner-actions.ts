'use server'

import config from '@payload-config'
import { refresh } from 'next/cache'
import { getPayload } from 'payload'
import * as z from 'zod'

import { ownerMove, type OwnerMoveResult } from '@/lib/owner-moves'
import { currentReader } from '@/lib/reader'

const id = z.number().int().positive()
const collection = z.enum(['articles', 'courses'])

const input = z.discriminatedUnion('move', [
  z.object({ collection, id, move: z.literal('send') }),
  z.object({ collection, id, move: z.literal('withdraw') }),
  z.object({ collection, id, move: z.literal('requestRemoval') }),
  z.object({ collection, id, move: z.literal('discard') }),
  z.object({ collection, id, move: z.literal('restore'), from: id }),
])

/** What the action accepts: the contract a caller types its call against. */
export type OwnerMoveInput = z.infer<typeof input>

/**
 * One owner move on an article or a course, made as the signed-in account:
 * `ownerMove` writes with access checks on, so the review rules decide. The
 * page is refreshed after a move that went through and after one an admin
 * decided first, so it shows the state that is now true.
 */
export async function ownerMoveAction(raw: unknown): Promise<OwnerMoveResult> {
  const parsed = input.safeParse(raw)
  const user = await currentReader()
  if (!parsed.success || !user) return { ok: false, reason: 'refused' }
  const { collection: slug, id: docId, ...move } = parsed.data
  const payload = await getPayload({ config })
  const result = await ownerMove(payload, user, { collection: slug, id: docId }, move)
  if (result.ok || result.reason === 'decided') refresh()
  return result
}
