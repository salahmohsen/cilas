import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import type { User } from '@/payload-types'

import { localServices } from '../../../testing/local-services.test-utils'
import { mockNetwork } from '../../../testing/msw-node.test-utils'
import { createTracker, uniq } from '../../../testing/payload.fixture'
import { trustedWrites } from '../../../testing/portal-lists.fixture'
import { account } from '../../../testing/portal.fixture'
import { resendInbox } from '../../../testing/resend.test-utils'
import { threadSince } from './catch-up'
import { VIEWER_ACTOR_ID } from './payload-source'

const inbox = resendInbox()
mockNetwork(inbox.handler, ...localServices)

const { track, cleanup } = createTracker()
let payload: Payload
let admin: User
let owner: User
let other: User

const userOf = async (key: 'admin' | 'student', name: string) => {
  const made = await account(payload, track, key, name)
  return (await payload.findByID({
    collection: 'users',
    id: made.id,
    depth: 0,
    overrideAccess: true,
  })) as User
}

beforeAll(async () => {
  payload = await getPayload({ config })
  admin = await userOf('admin', 'since-admin')
  owner = await userOf('student', 'since-owner')
  other = await userOf('student', 'since-other')
})

afterAll(async () => {
  if (!payload) return
  await cleanup(payload)
  await payload.destroy()
})

const message = (article: number, actor: User, body: string, at: string) =>
  payload.create({
    collection: 'thread-events',
    data: { article, kind: 'message', side: 'admin', actor: actor.id, at, body },
    depth: 0,
    overrideAccess: true,
  })

const since = (user: User, id: number, after: { at: string; id: number } | null) =>
  threadSince({ payload, user, locale: 'en', collection: 'articles', id, after })

describe('the catch-up read of one thread', () => {
  it('gives the events after the cursor to an admin and an owner, and refuses anyone else', async () => {
    const id = await trustedWrites(payload, track).create('articles', {
      title: uniq('since'),
      slug: uniq('since'),
      authors: [Number(owner.person)],
      tier: 'owner',
      review: { status: 'draft' },
    })
    const first = await message(id, admin, 'first', '2026-12-02T10:00:00.000Z')
    const second = await message(id, admin, 'second', '2026-12-02T10:00:00.000Z')
    await message(id, owner, 'third', '2026-12-02T10:05:00.000Z')

    const forAdmin = await since(admin, id, { at: first.at, id: first.id })
    expect(forAdmin).not.toBe('refused')
    expect((forAdmin as { body?: string }[]).map((event) => event.body)).toEqual([
      'second',
      'third',
    ])

    const forOwner = await since(owner, id, null)
    expect(forOwner).not.toBe('refused')
    const events = forOwner as { id: string; body?: string; actor: { id: string } }[]
    expect(events.map((event) => event.body)).toEqual(['first', 'second', 'third'])
    expect(events[1]!.id).toBe(String(second.id))
    expect(events[2]!.actor.id).toBe(VIEWER_ACTOR_ID)
    expect(events[0]!.actor.id).not.toBe(String(admin.id))

    expect(await since(other, id, null)).toBe('refused')
  })
})
