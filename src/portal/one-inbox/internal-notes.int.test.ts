import pg from 'pg'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { siteOrigin } from '@/lib/origin'
import { NOTIFICATION_CHANNEL, type ThreadWire } from '@/lib/realtime/events'
import { reviewKey } from '@/lib/reviewed-collections'
import config from '@/payload.config'
import type { User } from '@/payload-types'

import { localServices } from '../../../testing/local-services.test-utils'
import { mockNetwork } from '../../../testing/msw-node.test-utils'
import { createTracker, uniq } from '../../../testing/payload.fixture'
import { rest } from '../../../testing/payload-rest.test-utils'
import { trustedWrites } from '../../../testing/portal-lists.fixture'
import { account } from '../../../testing/portal.fixture'
import { resendInbox } from '../../../testing/resend.test-utils'
import { threadSince } from './catch-up'
import { inboxBadge } from './inbox-badge'
import { createPayloadSource } from './payload-source'
import type { ThreadRow } from './types'

const inbox = resendInbox()
mockNetwork(inbox.handler, ...localServices)

const { track, cleanup } = createTracker()
let payload: Payload
let listener: pg.Client
const heard: ThreadWire[] = []

type Session = { user: User; token: string }
let admin: Session
let owner: Session
let reviewer: Session
let other: Session

const session = async (key: 'admin' | 'student', name: string) => {
  const made = await account(payload, track, key, name)
  const { user, token } = await payload.login({
    collection: 'users',
    data: { email: made.email, password: made.password },
    depth: 0,
  })
  if (!token || !user) throw new Error(`No session for ${made.email}`)
  return { user, token } satisfies Session
}

beforeAll(async () => {
  payload = await getPayload({ config })
  admin = await session('admin', 'note-admin')
  owner = await session('student', 'note-owner')
  reviewer = await session('student', 'note-reviewer')
  other = await session('student', 'note-other')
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

const wiresFor = async (article: number) => {
  const barrier = JSON.stringify({ barrier: crypto.randomUUID() })
  await new Promise<void>((resolve) => {
    const onMessage = (msg: pg.Notification) => {
      if (msg.payload !== barrier) return
      listener.off('notification', onMessage)
      resolve()
    }
    listener.on('notification', onMessage)
    void listener.query('select pg_notify($1, $2)', [NOTIFICATION_CHANNEL, barrier])
  })
  const found = heard.filter((wire) => wire.collection === 'articles' && wire.document === article)
  heard.length = 0
  return found
}

const post = (path: string, json: unknown, who?: Session) =>
  rest('POST', path, { token: who?.token, json, headers: { Origin: siteOrigin() } })

const message = (article: number, body: string, who: Session, visibility?: unknown) =>
  post(
    'thread-events/message',
    { article, body, ...(visibility === undefined ? {} : { visibility }) },
    who,
  )

const reviewedArticle = async (label: string) => {
  const id = await trustedWrites(payload, track).create('articles', {
    title: uniq(label),
    slug: uniq(label),
    authors: [Number(owner.user.person)],
    tier: 'owner',
    review: { status: 'draft' },
  })
  await payload.update({
    collection: 'articles',
    id,
    data: { review: { status: 'submitted' } },
    user: owner.user,
    overrideAccess: false,
    depth: 0,
  })
  const assigned = await post(
    'thread-reviewers/assign',
    { collection: 'articles', id, userId: reviewer.user.id },
    admin,
  )
  expect(assigned.status).toBe(201)
  return id
}

const bodiesAs = async (id: number, who: Session) =>
  (
    await payload.find({
      collection: 'thread-events',
      where: { article: { equals: id } },
      sort: ['at', 'id'],
      depth: 0,
      pagination: false,
      user: who.user,
      overrideAccess: false,
    })
  ).docs.flatMap((event) => (event.kind === 'message' ? [event.body] : []))

const restBodiesAs = async (id: number, who: Session) => {
  const response = await rest(
    'GET',
    `thread-events?where[article][equals]=${id}&sort=at&limit=100&depth=0`,
    { token: who.token },
  )
  expect(response.status).toBe(200)
  const { docs } = (await response.json()) as { docs: { kind: string; body?: string }[] }
  return docs.flatMap((event) => (event.kind === 'message' ? [event.body] : []))
}

const load = (who: Session) =>
  createPayloadSource({ payload, user: who.user, locale: 'en', now: new Date() }).load()

const rowAs = async (id: number, who: Session) => {
  const data = await load(who)
  const key = reviewKey('articles', id)
  return {
    row: data.rows.find((row) => row.key === key) as ThreadRow | undefined,
    thread: data.threads[key],
  }
}

const statusOf = async (id: number) =>
  (
    (await payload.findByID({
      collection: 'articles',
      id,
      depth: 0,
      overrideAccess: true,
      select: { thread_status: true } as never,
    })) as unknown as { thread_status?: string | null }
  ).thread_status

describe('internal notes: POST /api/thread-events/message', () => {
  it('an admin and an assigned reviewer write a note; an owner and a stranger get 403', async () => {
    const id = await reviewedArticle('note-write')
    const byAdmin = await message(id, 'Admin note', admin, 'internal')
    expect(byAdmin.status).toBe(201)
    expect(((await byAdmin.json()) as { doc: { visibility: string } }).doc.visibility).toBe(
      'internal',
    )
    expect((await message(id, 'Reviewer note', reviewer, 'internal')).status).toBe(201)
    expect((await message(id, 'Owner note', owner, 'internal')).status).toBe(403)
    expect((await message(id, 'Stranger note', other, 'internal')).status).toBe(403)
    expect((await message(id, 'Stranger reply', other)).status).toBe(403)
    expect((await message(id, 'Owner reply', owner)).status).toBe(201)
    expect((await message(id, 'Admin reply', admin, 'public')).status).toBe(201)
  })

  it('refuses a visibility that is neither public nor internal: 400', async () => {
    const id = await reviewedArticle('note-bad')
    for (const visibility of ['private', 'INTERNAL', 1, null]) {
      expect((await message(id, 'Odd', admin, visibility)).status).toBe(400)
    }
  })

  it('a note does not move the thread status; a reply does', async () => {
    const id = await reviewedArticle('note-status')
    expect(await statusOf(id)).toBe('sent')
    await message(id, 'Only for admins', admin, 'internal')
    expect(await statusOf(id)).toBe('sent')
    await message(id, 'For the owner', admin)
    expect(await statusOf(id)).toBe('discussion')
  })
})

describe('internal notes: reads', () => {
  it('the owner reads no note anywhere: Local API, REST, catch-up; admin and reviewer read all', async () => {
    const id = await reviewedArticle('note-read')
    await message(id, 'Public reply', admin)
    await message(id, 'Secret note', reviewer, 'internal')

    expect(await bodiesAs(id, owner)).toEqual(['Public reply'])
    expect(await restBodiesAs(id, owner)).toEqual(['Public reply'])
    expect(await bodiesAs(id, admin)).toEqual(['Public reply', 'Secret note'])
    expect(await bodiesAs(id, reviewer)).toEqual(['Public reply', 'Secret note'])
    expect(await restBodiesAs(id, reviewer)).toEqual(['Public reply', 'Secret note'])
    const probe = await rest(
      'GET',
      `thread-events?where[body][like]=Secret&where[article][equals]=${id}`,
      { token: owner.token },
    )
    expect(((await probe.json()) as { docs: unknown[] }).docs).toEqual([])

    const since = async (who: Session) => {
      const events = await threadSince({
        payload,
        user: who.user,
        locale: 'en',
        collection: 'articles',
        id,
        after: null,
      })
      if (events === 'refused') throw new Error('refused')
      return events.flatMap((event) => (event.kind === 'message' ? [event.body] : []))
    }
    expect(await since(owner)).toEqual(['Public reply'])
    expect(await since(reviewer)).toEqual(['Public reply', 'Secret note'])
  })

  it('a note never bumps the owner row, preview or unread count; it does for the reviewer', async () => {
    const id = await reviewedArticle('note-row')
    await message(id, 'Public reply', admin)
    const before = await rowAs(id, owner)
    expect(before.row?.last).toMatchObject({ kind: 'message', body: 'Public reply' })
    const lastPublic = before.thread!.events.at(-1)!
    expect(
      (await post('thread-reads/mark', { article: id, event: Number(lastPublic.id) }, owner))
        .status,
    ).toBe(200)
    const badgeBefore = await inboxBadge(payload, owner.user)

    await message(id, 'Secret note', admin, 'internal')

    const after = await rowAs(id, owner)
    expect(after.row?.last).toMatchObject({ kind: 'message', body: 'Public reply' })
    expect(after.row?.at).toBe(before.row?.at)
    expect(after.row?.unread).toBe(0)
    expect(after.thread?.events.some((event) => JSON.stringify(event).includes('Secret'))).toBe(
      false,
    )
    expect(after.thread?.decision.canWriteInternalNote).toBe(false)
    expect(await inboxBadge(payload, owner.user)).toEqual(badgeBefore)

    const seen = await rowAs(id, reviewer)
    expect(seen.row?.last).toMatchObject({
      kind: 'message',
      body: 'Secret note',
      visibility: 'internal',
    })
    expect(seen.row?.unread).toBeGreaterThan(0)
    expect(seen.thread?.decision.canWriteInternalNote).toBe(true)
    expect((await rowAs(id, admin)).thread?.decision.canWriteInternalNote).toBe(true)
  })

  it('an owner cannot mark a note read, so its id stays unknown to them', async () => {
    const id = await reviewedArticle('note-mark')
    const created = await message(id, 'Secret note', admin, 'internal')
    const { doc } = (await created.json()) as { doc: { id: number } }
    const mark = (who: Session) => post('thread-reads/mark', { article: id, event: doc.id }, who)
    expect((await mark(owner)).status).toBe(400)
    expect((await mark(reviewer)).status).toBe(200)
  })

  it('an unassign takes the reviewer off the notes at once', async () => {
    const id = await reviewedArticle('note-unassign')
    await message(id, 'Secret note', admin, 'internal')
    expect(await bodiesAs(id, reviewer)).toEqual(['Secret note'])
    const off = await post(
      'thread-reviewers/unassign',
      { collection: 'articles', id, userId: reviewer.user.id },
      admin,
    )
    expect(off.status).toBe(200)
    expect(await bodiesAs(id, reviewer)).toEqual([])
    expect((await message(id, 'Another note', reviewer, 'internal')).status).toBe(403)
  })
})

describe('internal notes: live', () => {
  it('a note goes to admins and reviewers only; a reply also reaches the owner', async () => {
    const id = await reviewedArticle('note-live')
    await wiresFor(id)
    await message(id, 'Secret note', reviewer, 'internal')
    const [note] = await wiresFor(id)
    expect(note?.event).toMatchObject({ kind: 'message', visibility: 'internal' })
    expect(note?.recipients).toContain(admin.user.id)
    expect(note?.recipients).toContain(reviewer.user.id)
    expect(note?.recipients).not.toContain(owner.user.id)
    expect(note?.recipients).not.toContain(other.user.id)

    await message(id, 'Public reply', admin)
    const [reply] = await wiresFor(id)
    expect(reply?.event).not.toHaveProperty('visibility')
    expect(reply?.recipients).toContain(owner.user.id)
    expect(reply?.recipients).toContain(reviewer.user.id)
  })
})
