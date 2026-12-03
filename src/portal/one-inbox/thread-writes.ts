/**
 * The writes of the Inbox over HTTP: a message and a read mark of a thread, the read mark of
 * an update and its dismissal, reviewer assignments and initial approvals, and the reviewer search. Components
 * take props and never fetch; the Inbox calls these. A decision is not here: it goes
 * through the pending provider (`pending-decisions.ts`).
 */
import type { ItemThread } from './types'

type Target = Pick<ItemThread, 'type' | 'documentId'>

const post = async (fetcher: typeof fetch, url: string, body: object): Promise<unknown> => {
  const response = await fetcher(url, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!response.ok) throw new Error(`${url} answered ${response.status}`)
  return response.json()
}

/** The document, named by the column its thread rows use. */
const documentOf = ({ type, documentId }: Target) => ({ [type]: documentId })

/** A message, or with `internal` a note only admins and assigned reviewers read. */
export const postMessage = async (
  fetcher: typeof fetch,
  target: Target,
  body: string,
  visibility?: 'internal',
) => {
  const { doc } = (await post(fetcher, '/api/thread-events/message', {
    ...documentOf(target),
    body,
    ...(visibility ? { visibility } : {}),
  })) as { doc: { id: number; at: string; body: string } }
  return { id: String(doc.id), at: doc.at, body: doc.body, ...(visibility ? { visibility } : {}) }
}

/** Marks the notification behind an update row read or unread. */
export const patchUpdate = async (fetcher: typeof fetch, key: string, read: boolean) => {
  const response = await fetcher(`/api/notifications/${key.slice('update:'.length)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ read_at: read ? new Date().toISOString() : null }),
  })
  if (!response.ok) throw new Error(`the update answered ${response.status}`)
}

/** Dismisses the notification behind an update row. One already gone counts as dismissed. */
export const deleteUpdate = async (fetcher: typeof fetch, key: string) => {
  const response = await fetcher(`/api/notifications/${key.slice('update:'.length)}`, {
    method: 'DELETE',
    credentials: 'include',
  })
  if (!response.ok && response.status !== 404) {
    throw new Error(`the dismissal answered ${response.status}`)
  }
}

export const postRead = (fetcher: typeof fetch, target: Target, eventId: string) =>
  post(fetcher, '/api/thread-reads/mark', { ...documentOf(target), event: Number(eventId) })

/** An assigned reviewer, by account. Only an admin calls `assign` and `unassign`. */
type ReviewerTarget = Pick<ItemThread, 'collection' | 'documentId'>

const reviewerBody = ({ collection, documentId }: ReviewerTarget) => ({
  collection,
  id: documentId,
})

export const assignReviewer = (fetcher: typeof fetch, target: ReviewerTarget, account: number) =>
  post(fetcher, '/api/thread-reviewers/assign', { ...reviewerBody(target), userId: account })

export const unassignReviewer = (fetcher: typeof fetch, target: ReviewerTarget, account: number) =>
  post(fetcher, '/api/thread-reviewers/unassign', { ...reviewerBody(target), userId: account })

/** An assigned reviewer's initial approval of `version`, the newest send they saw. */
export const approveInitially = (fetcher: typeof fetch, target: ReviewerTarget, version: number) =>
  post(fetcher, '/api/thread-reviewers/approve', { ...reviewerBody(target), version })

/** An account an admin may assign: at most `CANDIDATES_MAX`, read for one query. */
export type Candidate = { id: number; name: string; email: string }

export const searchCandidates = async (
  fetcher: typeof fetch,
  target: ReviewerTarget,
  query: string,
  signal: AbortSignal,
): Promise<Candidate[]> => {
  const params = new URLSearchParams({
    q: query,
    collection: target.collection,
    id: String(target.documentId),
  })
  const response = await fetcher(`/api/thread-reviewers/candidates?${params}`, {
    credentials: 'include',
    signal,
  })
  if (!response.ok) throw new Error(`candidates answered ${response.status}`)
  return ((await response.json()) as { candidates: Candidate[] }).candidates
}

/** Turns draft mode off again when the Preview dialog closes. */
export const exitPreview = (fetcher: typeof fetch) =>
  fetcher('/api/preview/exit', { method: 'POST', credentials: 'include' }).then(
    () => undefined,
    () => undefined,
  )
