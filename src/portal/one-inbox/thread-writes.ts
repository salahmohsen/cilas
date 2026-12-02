/**
 * The writes of a thread over HTTP: a message and a read mark. Components take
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

export const postRead = (fetcher: typeof fetch, target: Target, eventId: string) =>
  post(fetcher, '/api/thread-reads/mark', { ...documentOf(target), event: Number(eventId) })
