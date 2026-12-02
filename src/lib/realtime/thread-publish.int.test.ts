import pg from 'pg'
import { createLocalReq, getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import type { User } from '@/payload-types'

import { localServices } from '../../../testing/local-services.test-utils'
import { mockNetwork } from '../../../testing/msw-node.test-utils'
import { createTracker, uniq } from '../../../testing/payload.fixture'
import { rest } from '../../../testing/payload-rest.test-utils'
import { trustedWrites } from '../../../testing/portal-lists.fixture'
import { account } from '../../../testing/portal.fixture'
import { resendInbox } from '../../../testing/resend.test-utils'
import { latestVersionOf } from '../latest-version'
import { siteOrigin } from '../origin'
import { NOTIFICATION_CHANNEL, TAB_HEADER, type ThreadWire } from './events'
import { MAX_PAYLOAD } from './send'
import { LIVE_TEXT_MAX, threadWireTexts } from './thread-publish'

const inbox = resendInbox()
mockNetwork(inbox.handler, ...localServices)

const { track, cleanup } = createTracker()
let payload: Payload
let listener: pg.Client
let admin: User
let adminToken: string
let owner: User
let ownerToken: string
let other: User
const heard: ThreadWire[] = []

const session = async (key: 'admin' | 'student', name: string) => {
  const made = await account(payload, track, key, name)
  const { user, token } = await payload.login({
    collection: 'users',
    data: { email: made.email, password: made.password },
    depth: 0,
  })
  if (!token || !user) throw new Error(`No session for ${made.email}`)
  return { user, token }
}

const delivered = async () => {
  const barrier = JSON.stringify({ barrier: crypto.randomUUID() })
  const reached = new Promise<void>((resolve) => {
    const onMessage = (msg: pg.Notification) => {
      if (msg.payload !== barrier) return
      listener.off('notification', onMessage)
      resolve()
    }
    listener.on('notification', onMessage)
  })
  await listener.query('select pg_notify($1, $2)', [NOTIFICATION_CHANNEL, barrier])
  await reached
}

const publishedFor = async (article: number) => {
  await delivered()
  const found = heard.filter((wire) => wire.collection === 'articles' && wire.document === article)
  heard.length = 0
  return found
}

beforeAll(async () => {
  payload = await getPayload({ config })
  ;({ user: admin, token: adminToken } = await session('admin', 'live-admin'))
  ;({ user: owner, token: ownerToken } = await session('student', 'live-owner'))
  ;({ user: other } = await session('student', 'live-other'))
  listener = new pg.Client({ connectionString: process.env.DATABASE_URL })
  await listener.connect()
  listener.on('notification', (msg) => {
    const wire = JSON.parse(msg.payload!) as Partial<ThreadWire>
    if (wire.stream === 'thread') heard.push(wire as ThreadWire)
  })
  await listener.query(`LISTEN ${NOTIFICATION_CHANNEL}`)
})

afterAll(async () => {
  await listener?.end()
  if (!payload) return
  await cleanup(payload)
  await payload.destroy()
})

const draftArticle = (label: string) =>
  trustedWrites(payload, track).create('articles', {
    title: uniq(label),
    slug: uniq(label),
    authors: [Number(owner.person)],
    tier: 'owner',
    review: { status: 'draft' },
  })

const submit = (id: number) =>
  payload.update({
    collection: 'articles',
    id,
    data: { review: { status: 'submitted' } },
    user: owner,
    overrideAccess: false,
    depth: 0,
  })

const eventIds = async (id: number) =>
  (
    await payload.find({
      collection: 'thread-events',
      where: { article: { equals: id } },
      sort: ['at', 'id'],
      depth: 0,
      pagination: false,
      overrideAccess: true,
    })
  ).docs.map((event) => event.id)

const expectOnePerEvent = (wires: ThreadWire[], before: number[], after: number[]) => {
  const added = after.filter((id) => !before.includes(id))
  expect(added.length).toBeGreaterThan(0)
  expect(wires.map((wire) => wire.event?.id).toSorted()).toEqual(added.toSorted())
  for (const wire of wires) {
    expect(wire.recipients).toEqual(expect.arrayContaining([admin.id, owner.id]))
    expect(wire.recipients).not.toContain(other.id)
  }
}

describe('live thread events', () => {
  it('a change, a message and a decision each publish once, to the readers of the thread only', async () => {
    const id = await draftArticle('live-all')
    await publishedFor(id)

    let before = await eventIds(id)
    await submit(id)
    const change = await publishedFor(id)
    expectOnePerEvent(change, before, await eventIds(id))
    expect(change[0]).toMatchObject({
      actor: owner.id,
      event: { kind: 'change', side: 'owner', whole: false },
    })
    expect(change[0].event).not.toHaveProperty('parts')

    before = await eventIds(id)
    const long = 'x'.repeat(LIVE_TEXT_MAX + 20)
    const posted = await rest('POST', 'thread-events/message', {
      token: ownerToken,
      json: { article: id, body: long },
      headers: { Origin: siteOrigin(), [TAB_HEADER]: 'tab-owner' },
    })
    expect(posted.status).toBe(201)
    const message = await publishedFor(id)
    expectOnePerEvent(message, before, await eventIds(id))
    expect(message[0]).toMatchObject({
      origin: 'tab-owner',
      event: { kind: 'message', whole: false },
    })
    expect(message[0].event?.body).toHaveLength(LIVE_TEXT_MAX)

    before = await eventIds(id)
    const latest = await latestVersionOf(payload, 'articles', id, { overrideAccess: true })
    const decided = await rest('POST', `articles/${id}/review`, {
      token: adminToken,
      json: { to: 'approved', tier: 'community', updatedAt: latest!.updatedAt },
      headers: { Origin: siteOrigin() },
    })
    expect(decided.status).toBe(200)
    const decision = await publishedFor(id)
    expectOnePerEvent(decision, before, await eventIds(id))
    expect(decision.at(-1)).toMatchObject({
      actor: admin.id,
      event: { kind: 'status', status: 'published', side: 'admin' },
    })
  })

  it('publishes nothing for a write that rolls back', async () => {
    const id = await draftArticle('live-rollback')
    await submit(id)
    await publishedFor(id)
    const transactionID = await payload.db.beginTransaction()
    if (!transactionID) throw new Error('Needs a database transaction')
    const req = await createLocalReq({}, payload)
    req.transactionID = transactionID
    await payload.create({
      collection: 'thread-events',
      data: {
        article: id,
        kind: 'message',
        side: 'admin',
        actor: admin.id,
        at: new Date().toISOString(),
        body: 'never',
      },
      overrideAccess: true,
      req,
    })
    expect(await publishedFor(id)).toEqual([])
    await payload.db.rollbackTransaction(transactionID)
    expect(await publishedFor(id)).toEqual([])
  })

  it('leaves the event out of a payload over the NOTIFY limit, keeping the thread', () => {
    const wire: ThreadWire = {
      stream: 'thread',
      recipients: [1, 2],
      actor: 1,
      collection: 'articles',
      document: 4,
      event: {
        id: 9,
        at: '2026-12-02T10:00:00.000Z',
        kind: 'message',
        side: 'admin',
        actorName: 'x'.repeat(MAX_PAYLOAD),
        body: 'Hi',
        whole: true,
      },
    }
    const [text, ...more] = threadWireTexts(wire)
    expect(more).toEqual([])
    expect(Buffer.byteLength(JSON.stringify(wire))).toBeGreaterThan(MAX_PAYLOAD)
    const sent = JSON.parse(text!) as ThreadWire
    expect(sent.event).toBeUndefined()
    expect(sent).toMatchObject({ stream: 'thread', collection: 'articles', document: 4 })
    const small = { ...wire, event: { ...wire.event!, actorName: 'Sam' } }
    expect(threadWireTexts(small).map((one) => JSON.parse(one))).toEqual([small])
  })

  it('splits a recipient list over the NOTIFY limit, each text keeping the event', () => {
    const recipients = Array.from({ length: 2000 }, (_, at) => 100000 + at)
    const wire: ThreadWire = {
      stream: 'thread',
      recipients,
      actor: 1,
      collection: 'articles',
      document: 4,
      event: {
        id: 9,
        at: '2026-12-02T10:00:00.000Z',
        kind: 'message',
        side: 'admin',
        actorName: 'Sam',
        body: 'Hi',
        whole: true,
      },
    }
    const texts = threadWireTexts(wire)
    expect(texts.length).toBeGreaterThan(1)
    for (const text of texts) expect(Buffer.byteLength(text)).toBeLessThanOrEqual(MAX_PAYLOAD)
    const sent = texts.map((text) => JSON.parse(text) as ThreadWire)
    expect(sent.flatMap((one) => one.recipients)).toEqual(recipients)
    for (const one of sent) expect(one.event).toEqual(wire.event)
  })
})
