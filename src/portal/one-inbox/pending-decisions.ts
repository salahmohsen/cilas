/**
 * The decisions of the Inbox on the pending provider: the one path of a
 * decision, the same as To review's. What waits is read back from the queued
 * request, so it is still shown after a visit to another page.
 */
import { useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'

import { useRouter } from '@/i18n/navigation'
import type { ReviewTo } from '@/lib/review-moves'
import type { PendingState } from '@/portal/pending/machine'
import { usePending, usePendingStore } from '@/portal/pending/pending-provider'

import type { Move } from './thread-model'
import type { ItemThread, PublishTier } from './types'

/** A decision the reader made that the data does not show yet. */
export type PendingDecision = {
  key: string
  move: Move
  tier?: PublishTier
  /** The title of the chosen cycle, for a course. */
  cycle?: string
  state: Exclude<PendingState, 'undone'>
  /** The server refused to let this account decide: signing in again is the way on. */
  signedOut: boolean
}

/** Why the server refused the last decision on a copy. */
export type Refusal = { copy: string; message: string | null; stale: boolean }

/** Where each decision of an admin goes (`review-moves.ts`), and the line of its undo toast. */
const REQUESTS = {
  approve: { to: 'approved', line: 'approving' },
  decline: { to: 'rejected', line: 'declining' },
  remove: { to: 'draft', line: 'removing' },
  keep: { to: 'rejected', line: 'keeping' },
} as const satisfies Record<Exclude<Move, 'withdraw'>, { to: ReviewTo; line: string }>

export type AdminMove = keyof typeof REQUESTS

type Body = {
  to: ReviewTo
  note: string | null
  tier?: PublishTier
  cycle?: number
  updatedAt: string
}

const moveOf = (to: ReviewTo, removal: boolean): Move =>
  to === 'approved' ? 'approve' : to === 'draft' ? 'remove' : removal ? 'keep' : 'decline'

export function usePendingDecisions(threads: Record<string, ItemThread>) {
  const t = useTranslations('Portal.pending')
  const store = usePendingStore()
  const queue = usePending()
  const router = useRouter()
  const [refusals, setRefusals] = useState<Record<string, Refusal>>({})

  const waiting: Record<string, PendingDecision> = {}
  // In the order the reader made them, so U takes back the newest.
  for (const [key, item] of store.getSnapshot()) {
    const thread = threads[key]
    const copy = thread?.decision.copy
    const body = item.request.body as Body
    // Once the data has moved past the copy the decision named, the thread shows it itself.
    if (!copy || copy.updatedAt !== body.updatedAt || item.state === 'undone') continue
    const cycle = thread.decision.cycles?.find(({ id }) => Number(id) === body.cycle)?.title
    waiting[key] = {
      key,
      move: moveOf(body.to, copy.request === 'removal'),
      ...(body.tier ? { tier: body.tier } : {}),
      ...(cycle ? { cycle } : {}),
      state: item.state,
      signedOut: item.status === 403,
    }
  }

  // One word for each state of each item: the effect below runs when it changes.
  const states = queue.items
    .filter(({ key }) => key in threads)
    .map(({ key, view }) => `${key}=${view.state}`)
    .join(' ')
  useEffect(() => {
    for (const [key, item] of store.getSnapshot()) {
      if (!(key in threads)) continue
      // The decision landed: the server's data has the new event and status.
      if (item.state === 'sent') router.refresh()
      if (item.state !== 'undone') continue
      const result = item.result as { error?: unknown } | null | undefined
      const copy = (item.request.body as Body).updatedAt
      // A refusal says why; an Undo does not. Either way the item leaves the queue at once, so
      // the next decision on this document is not refused as already queued.
      if (item.status === 400 || item.status === 409) {
        setRefusals((was) => ({
          ...was,
          [key]: {
            copy,
            stale: item.status === 409,
            message: typeof result?.error === 'string' ? result.error : null,
          },
        }))
        // A stale copy: read the new one, so the next decision names it.
        if (item.status === 409) router.refresh()
      }
      queueMicrotask(() => store.dismiss(key))
    }
    // Only a change of state acts: new data must not refresh or refuse again.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [states])

  return {
    waiting,
    refusals,
    decide: (
      thread: ItemThread,
      move: AdminMove,
      { note, tier, cycle }: { note: string; tier?: PublishTier; cycle?: string },
    ): boolean => {
      const copy = thread.decision.copy
      if (!copy) return false
      const { to, line } = REQUESTS[move]
      const approving = move === 'approve'
      setRefusals(({ [thread.key]: _gone, ...rest }) => rest)
      return store.decide({
        key: thread.key,
        label: thread.title,
        toastLine: (n) => t(line, { n }),
        request: {
          url: `/api/${thread.collection}/${thread.documentId}/review`,
          body: {
            to,
            note: note.trim() || null,
            ...(approving && tier ? { tier } : {}),
            ...(approving && thread.collection === 'courses' ? { cycle: Number(cycle) } : {}),
            updatedAt: copy.updatedAt,
          } satisfies Body,
        },
      })
    },
    undo: (key: string) => store.undo(key),
    retry: (key: string) => store.retry(key),
  }
}
