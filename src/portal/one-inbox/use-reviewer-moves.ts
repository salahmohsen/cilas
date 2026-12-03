import { useCallback, useState } from 'react'

import { sendCount } from '@/lib/thread-state'

import {
  approveInitially,
  assignReviewer,
  searchCandidates,
  unassignReviewer,
  type Candidate,
} from './thread-writes'
import type { ItemThread } from './types'

type Target = Pick<ItemThread, 'key' | 'collection' | 'documentId'>

/** The item a reviewer search is for. */
export type CandidateTarget = Pick<ItemThread, 'collection' | 'documentId'>

export type ApprovalState = 'idle' | 'busy' | 'failed'

/**
 * The reviewer moves of the Inbox: an admin assigns and removes reviewers, a
 * reviewer gives an initial approval. Each write reads the page again after
 * it, so the sidebar and the thread show the server's answer; the event also
 * comes live to the other readers.
 */
export function useReviewerMoves(fetcher: typeof fetch, refresh: () => void) {
  const [approvals, setApprovals] = useState<Record<string, ApprovalState>>({})

  const search = useCallback(
    (target: CandidateTarget, query: string, signal: AbortSignal): Promise<Candidate[]> =>
      searchCandidates(fetcher, target, query, signal),
    [fetcher],
  )

  /** Assigns the accounts one at a time, and answers those that did not go through. */
  const assign = async (target: Target, accounts: number[]) => {
    const refused: number[] = []
    for (const account of accounts) {
      await assignReviewer(fetcher, target, account).catch(() => refused.push(account))
    }
    if (refused.length < accounts.length) refresh()
    return refused
  }

  const unassign = async (target: Target, account: number) => {
    await unassignReviewer(fetcher, target, account)
    refresh()
  }

  /** Approves the newest send in `target.events`; a newer one on the server is refused. */
  const approve = async (target: Target & Pick<ItemThread, 'events'>) => {
    if (approvals[target.key] === 'busy') return
    setApprovals((was) => ({ ...was, [target.key]: 'busy' }))
    try {
      await approveInitially(fetcher, target, sendCount(target.events))
      setApprovals((was) => ({ ...was, [target.key]: 'idle' }))
    } catch {
      setApprovals((was) => ({ ...was, [target.key]: 'failed' }))
    }
    // Also after a refusal: a newer send shows, and the next approval names it.
    refresh()
  }

  return {
    approvalOf: (key: string): ApprovalState => approvals[key] ?? 'idle',
    search,
    assign,
    unassign,
    approve,
  }
}
