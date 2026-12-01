import { describe, expect, it } from 'vitest'

import { createFixtureSource } from './fixture-source'
import { inboxReducer, initialState } from './inbox-state'
import { liveOf } from './thread-model'

const load = async (side: 'admin' | 'owner' = 'admin') =>
  createFixtureSource({ locale: 'en', side, now: new Date() }).load()

describe('the cycle of an approval', () => {
  it('stays in the status event that the decision writes', async () => {
    const data = await load()
    const course = Object.values(data.threads).find((thread) => thread.decision.cycles)!
    const cycle = course.decision.cycles![0]!.title
    const waiting = inboxReducer(initialState(data), {
      type: 'decide',
      key: course.key,
      pending: { move: 'approve', tier: 'public', cycle, endsAt: Date.now() + 5000 },
    })
    const landed = inboxReducer(waiting, {
      type: 'commit',
      key: course.key,
      at: new Date().toISOString(),
    })
    expect(landed.threads[course.key]!.events.at(-1)).toMatchObject({
      kind: 'status',
      status: 'published',
      tier: 'public',
      cycle,
    })
  })

  it('is left out of an event when the decision has none', async () => {
    const data = await load()
    const article = Object.values(data.threads).find((thread) => thread.type === 'article')!
    const waiting = inboxReducer(initialState(data), {
      type: 'decide',
      key: article.key,
      pending: { move: 'approve', tier: 'community', endsAt: Date.now() + 5000 },
    })
    const landed = inboxReducer(waiting, {
      type: 'commit',
      key: article.key,
      at: new Date().toISOString(),
    })
    expect(landed.threads[article.key]!.events.at(-1)).not.toHaveProperty('cycle')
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
