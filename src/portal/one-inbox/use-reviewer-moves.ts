import { useCallback, useState } from 'react'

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
  /** The reviewer whose removal runs now, by account. */
  const [removing, setRemoving] = useState<number | null>(null)
  const [removeFailed, setRemoveFailed] = useState<string | null>(null)
  const [approvals, setApprovals] = useState<Record<string, ApprovalState>>({})

  const search = useCallback(
    (target: CandidateTarget, query: string, signal: AbortSignal): Promise<Candidate[]> =>
      searchCandidates(fetcher, target, query, signal),
    [fetcher],
  )

  const assign = async (target: Target, account: number) => {
    await assignReviewer(fetcher, target, account)
    refresh()
  }

  const unassign = async (target: Target, account: number) => {
    if (removing !== null) return
    setRemoving(account)
    setRemoveFailed(null)
    try {
      await unassignReviewer(fetcher, target, account)
      refresh()
    } catch {
      setRemoveFailed(target.key)
    } finally {
      setRemoving(null)
    }
  }

  const approve = async (target: Target) => {
    if (approvals[target.key] === 'busy') return
    setApprovals((was) => ({ ...was, [target.key]: 'busy' }))
    try {
      await approveInitially(fetcher, target)
      setApprovals((was) => ({ ...was, [target.key]: 'idle' }))
      refresh()
    } catch {
      setApprovals((was) => ({ ...was, [target.key]: 'failed' }))
    }
  }

  return {
    removing,
    /** The item whose last removal failed. */
    removeFailed,
    approvalOf: (key: string): ApprovalState => approvals[key] ?? 'idle',
    search,
    assign,
    unassign,
    approve,
  }
}
