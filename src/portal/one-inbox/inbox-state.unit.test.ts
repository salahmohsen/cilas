import { describe, expect, it } from 'vitest'

import { createFixtureSource } from './fixture-source'
import { inboxReducer, initialState, selectAction, viewOf } from './inbox-state'
import { liveOf } from './thread-model'
import type { MessageEvent } from './types'

const load = async (side: 'admin' | 'owner' = 'admin') =>
  createFixtureSource({ locale: 'en', side, now: new Date() }).load()

const walking = async () => {
  const data = await load()
  const thread = Object.values(data.threads).find(({ documentId }) => documentId === 150)!
  return { data, thread }
}

const saved = (id: string, viewer: MessageEvent['actor']) =>
  ({
    id,
    at: new Date(Date.now() + 1000).toISOString(),
    actor: viewer,
    kind: 'message',
    body: 'Thank you.',
  }) satisfies MessageEvent

describe('a message on its way', () => {
  it('is no event until the server saves it, then shows once, also when the data holds it', async () => {
    const { data, thread } = await walking()
    const sending = inboxReducer(initialState, {
      type: 'sending',
      key: thread.key,
      message: { id: 'sending-0', body: 'Thank you.' },
    })
    expect(viewOf(data, sending).threads[thread.key]!.events).toEqual(thread.events)

    const event = saved('77', data.viewer)
    const sent = inboxReducer(sending, {
      type: 'sentMessage',
      key: thread.key,
      id: 'sending-0',
      event,
    })
    expect(sent.sending[thread.key]).toEqual([])
    expect(viewOf(data, sent).threads[thread.key]!.events.at(-1)).toEqual(event)

    const loaded = {
      ...data,
      threads: { ...data.threads, [thread.key]: { ...thread, events: [...thread.events, event] } },
    }
    expect(
      viewOf(loaded, sent).threads[thread.key]!.events.filter(({ id }) => id === '77'),
    ).toHaveLength(1)
  })

  it('goes back into the box when it does not save, before what was typed since', async () => {
    const { thread } = await walking()
    const sending = inboxReducer(initialState, {
      type: 'sending',
      key: thread.key,
      message: { id: 'sending-0', body: 'First.' },
    })
    const typed = inboxReducer(sending, { type: 'draft', key: thread.key, text: 'Second.' })
    const failed = inboxReducer(typed, { type: 'sendFailed', key: thread.key, id: 'sending-0' })
    expect(failed.drafts[thread.key]).toBe('First.\nSecond.')
    expect(failed.sendFailed[thread.key]).toBe(true)
    expect(failed.sending[thread.key]).toEqual([])
  })
})

describe('what the reader read', () => {
  it('stays read when the data is older than the reader', async () => {
    const { data, thread } = await walking()
    const read = inboxReducer(initialState, selectAction(data, thread.key, true))
    const view = viewOf(data, read)
    expect(view.rows.find(({ key }) => key === thread.key)).toMatchObject({ unread: 0 })
    expect(view.threads[thread.key]!.lastReadEventId).toBe(thread.events.at(-1)!.id)
  })

  it('does not hide an event that arrives after it', async () => {
    const { data, thread } = await walking()
    const read = inboxReducer(initialState, selectAction(data, thread.key, true))
    const other = Object.values(data.threads[thread.key]!.events).find(
      (event) => event.actor.id !== data.viewer.id,
    )!
    const later = {
      ...data,
      threads: {
        ...data.threads,
        [thread.key]: { ...thread, events: [...thread.events, { ...other, id: 'later' }] },
      },
    }
    expect(viewOf(later, read).rows.find(({ key }) => key === thread.key)).toMatchObject({
      unread: 1,
    })
  })
})

describe('a publication', () => {
  it('is live with no tier, as its type says', async () => {
    const data = await load()
    const publications = Object.values(data.threads).filter(
      (thread) => thread.type === 'publication',
    )
    expect(publications.length).toBeGreaterThan(0)
    for (const thread of publications) {
      expect(thread.liveTierAtStart).toBeNull()
      expect(liveOf(thread).tier).toBeNull()
    }
    expect(publications.some((thread) => liveOf(thread).live)).toBe(true)
  })
})
