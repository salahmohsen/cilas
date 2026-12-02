/**
 * The writes of the Inbox over HTTP: a message and a read mark of a thread, and the read mark of
 * an update. Components take
 * props and never fetch; the Inbox calls these. A decision is not here: it goes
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

export const postMessage = async (fetcher: typeof fetch, target: Target, body: string) => {
  const { doc } = (await post(fetcher, '/api/thread-events/message', {
    ...documentOf(target),
    body,
  })) as { doc: { id: number; at: string; body: string } }
  return { id: String(doc.id), at: doc.at, body: doc.body }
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

export const postRead = (fetcher: typeof fetch, target: Target, eventId: string) =>
  post(fetcher, '/api/thread-reads/mark', { ...documentOf(target), event: Number(eventId) })
