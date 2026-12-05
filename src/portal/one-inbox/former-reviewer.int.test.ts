import { draftMode } from 'next/headers'
import pg from 'pg'
import { getPayload, type CollectionBeforeOperationHook, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { getArticleForReading } from '@/api/articles.api'
import { POST as graphqlPost } from '@/app/(payload)/api/graphql/route'
import { GET as preview } from '@/app/(frontend)/api/preview/route'
import { siteOrigin } from '@/lib/origin'
import { NOTIFICATION_CHANNEL, type ThreadWire } from '@/lib/realtime/events'
import config from '@/payload.config'
import type { User } from '@/payload-types'

import { localServices } from '../../../testing/local-services.test-utils'
import { mockNetwork } from '../../../testing/msw-node.test-utils'
import { runInRequest } from '../../../testing/next-request.test-utils'
import { navigationOutcome } from '../../../testing/redirect.test-utils'
import { createTracker, uniq } from '../../../testing/payload.fixture'
import { rest } from '../../../testing/payload-rest.test-utils'
import { trustedWrites } from '../../../testing/portal-lists.fixture'
import { account } from '../../../testing/portal.fixture'
import { richText } from '../../../testing/rich-text.fixture'
import { resendInbox } from '../../../testing/resend.test-utils'
import { threadSince } from './catch-up'
import { inboxBadge } from './inbox-badge'
import { createPayloadSource } from './payload-source'
import { writesThread } from './thread-model'

const inbox = resendInbox()
mockNetwork(inbox.handler, ...localServices)

const { track, cleanup } = createTracker()
let payload: Payload
let listener: pg.Client
const heard: ThreadWire[] = []

type Session = { user: User; token: string; email: string }
let admin: Session
let owner: Session
let former: Session
let current: Session

const session = async (key: 'admin' | 'student', name: string) => {
  const made = await account(payload, track, key, name)
  const { user, token } = await payload.login({
    collection: 'users',
    data: { email: made.email, password: made.password },
    depth: 0,
  })
  if (!token || !user) throw new Error(`No session for ${made.email}`)
  return { user, token, email: made.email } satisfies Session
}

const post = (path: string, json: unknown, who?: Session) =>
  rest('POST', path, { token: who?.token, json, headers: { Origin: siteOrigin() } })

const as = (who: Session) => ({ user: who.user, overrideAccess: false, depth: 0 }) as const

const assign = (id: number, who: Session) =>
  post('thread-reviewers/assign', { collection: 'articles', id, userId: who.user.id }, admin)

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

const graphql = async (query: string, who: Session) => {
  const response = await graphqlPost(
    new Request('http://localhost:3000/api/graphql', {
      method: 'POST',
      headers: { Authorization: `JWT ${who.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query }),
    }),
  )
  return (await response.json()) as { data?: Record<string, unknown> | null }
}

const previewAs = async (slug: string, who: Session) =>
  (
    await runInRequest(
      async () => {
        await navigationOutcome(() =>
          preview(
            new Request(`http://localhost/api/preview?collection=articles&slug=${slug}&locale=en`),
          ),
        )
        return (await draftMode()).isEnabled
      },
      { headers: { authorization: `JWT ${who.token}` } },
    )
  ).result

const eventIds = async (id: number, who: Session) =>
  (
    await payload.find({
      collection: 'thread-events',
      where: { article: { equals: id } },
      sort: ['at', 'id'],
      pagination: false,
      ...as(who),
    })
  ).docs.map((event) => event.id)

const restEventIds = async (id: number, who: Session) => {
  const response = await rest(
    'GET',
    `thread-events?${new URLSearchParams({ 'where[article][equals]': String(id), limit: '100', depth: '0' })}`,
    { token: who.token },
  )
  return ((await response.json()) as { docs: { id: number }[] }).docs.map((event) => event.id)
}

const loadAs = (who: Session) =>
  createPayloadSource({ payload, user: who.user, locale: 'en', now: new Date() }).load()

const threadIn = async (who: Session, id: number, collection = 'articles') =>
  Object.values((await loadAs(who)).threads).find(
    (thread) => thread.documentId === id && thread.collection === collection,
  )

let id: number
let slug: string
let titleAtClose: string
let titleNow: string
let closing: { id: number; at: string }
let roundTwo: { note: number; reply: number }

beforeAll(async () => {
  payload = await getPayload({ config })
  admin = await session('admin', 'former-admin')
  owner = await session('student', 'former-owner')
  former = await session('student', 'former-reviewer')
  current = await session('student', 'former-current')
  listener = new pg.Client({ connectionString: process.env.DATABASE_URL })
  await listener.connect()
  listener.on('notification', (msg) => {
    const wire = JSON.parse(msg.payload!) as Partial<ThreadWire>
    if (wire.stream === 'thread') heard.push(wire as ThreadWire)
  })
  await listener.query(`LISTEN ${NOTIFICATION_CHANNEL}`)

  slug = uniq('former')
  titleAtClose = uniq('Round one title')
  titleNow = uniq('Round two title')
  id = await trustedWrites(payload, track).create('articles', {
    title: titleAtClose,
    slug,
    authors: [Number(owner.user.person)],
    tier: 'owner',
    review: { status: 'draft' },
  })
  const asOwner = as(owner)
  await payload.update({
    collection: 'articles',
    id,
    data: { review: { status: 'submitted' } },
    ...asOwner,
  })
  expect((await assign(id, former)).status).toBe(201)
  const roundOneNote = { article: id, body: 'Round one note', visibility: 'internal' }
  expect((await post('thread-events/message', roundOneNote, admin)).status).toBe(201)
  expect(
    (await post('thread-events/message', { article: id, body: 'Round one reply' }, owner)).status,
  ).toBe(201)
  expect(
    (await post('thread-reviewers/approve', { collection: 'articles', id, version: 1 }, former))
      .status,
  ).toBe(200)
  await payload.update({
    collection: 'articles',
    id,
    data: { review: { status: 'draft' } },
    ...asOwner,
  })
  const last = (
    await payload.find({
      collection: 'thread-events',
      where: { article: { equals: id } },
      sort: ['-at', '-id'],
      limit: 1,
      depth: 0,
      overrideAccess: true,
    })
  ).docs[0]!
  closing = { id: last.id, at: last.at }

  await payload.update({
    collection: 'articles',
    id,
    data: { title: titleNow },
    draft: true,
    ...asOwner,
  })
  await payload.update({
    collection: 'articles',
    id,
    data: { review: { status: 'submitted' } },
    ...asOwner,
  })
  expect((await assign(id, current)).status).toBe(201)
  const note = await post(
    'thread-events/message',
    { article: id, body: 'Round two note', visibility: 'internal' },
    admin,
  )
  const reply = await post('thread-events/message', { article: id, body: 'Round two' }, owner)
  roundTwo = {
    note: ((await note.json()) as { doc: { id: number } }).doc.id,
    reply: ((await reply.json()) as { doc: { id: number } }).doc.id,
  }
  await wiresFor(id)
})

afterAll(async () => {
  await listener?.end()
  if (!payload) return
  await cleanup(payload)
  await payload.destroy()
})

describe('a former reviewer reads the closed round, and nothing after it', () => {
  it('keeps the row with the closing event, and reads none of the rows', async () => {
    const rows = await payload.find({
      collection: 'thread-reviewers',
      where: { and: [{ article: { equals: id } }, { user: { equals: former.user.id } }] },
      depth: 0,
      overrideAccess: true,
    })
    expect(rows.docs).toHaveLength(1)
    expect(rows.docs[0]).toMatchObject({ ended_event_id: closing.id })
    expect(Date.parse(rows.docs[0]!.ended_at!)).toBe(Date.parse(closing.at))

    const readRows = (who: Session) =>
      payload.find({
        collection: 'thread-reviewers',
        where: { article: { equals: id } },
        ...as(who),
      })
    await expect(readRows(former)).rejects.toMatchObject({ status: 403 })
    expect((await readRows(current)).docs.length).toBeGreaterThan(0)
  })

  it('reads the events up to the closing one, the round-one note included, through Local API, REST and GraphQL', async () => {
    const all = await eventIds(id, admin)
    const upToClose = all.filter((event) => event <= closing.id)
    expect(upToClose.length).toBeGreaterThan(3)
    expect(all.length).toBeGreaterThan(upToClose.length)

    expect(await eventIds(id, former)).toEqual(upToClose)
    expect((await restEventIds(id, former)).toSorted((a, b) => a - b)).toEqual(upToClose)
    const query = `{ ThreadEvents(where: { article: { equals: ${id} } }, limit: 100) { docs { id body } } }`
    const viaGraphql = (
      (await graphql(query, former)).data?.ThreadEvents as {
        docs: { id: number; body: string | null }[]
      }
    ).docs
    expect(viaGraphql.map((event) => Number(event.id)).toSorted((a, b) => a - b)).toEqual(upToClose)
    expect(viaGraphql.map((event) => event.body)).toContain('Round one note')
    expect(viaGraphql.map((event) => event.body)).not.toContain('Round two note')

    const now = await eventIds(id, current)
    expect(now).toContain(roundTwo.note)
    expect(now).toContain(roundTwo.reply)
    expect(await restEventIds(id, current)).toContain(roundTwo.note)
  })

  it('reads no draft, no version and no preview of the document', async () => {
    const draft = await payload.find({
      collection: 'articles',
      where: { id: { equals: id } },
      draft: true,
      ...as(former),
    })
    expect(draft.docs).toEqual([])
    const versions = await payload
      .findVersions({ collection: 'articles', where: { parent: { equals: id } }, ...as(former) })
      .catch(() => ({ docs: [] }))
    expect(versions.docs).toEqual([])
    const viaGraphql = await graphql(
      `{ Article(id: ${id}, draft: true) { title } versionsArticles(where: { parent: { equals: ${id} } }) { docs { id } } }`,
      former,
    )
    expect(viaGraphql.data?.Article ?? null).toBeNull()
    expect((viaGraphql.data?.versionsArticles as { docs: unknown[] } | null)?.docs ?? []).toEqual(
      [],
    )
    expect(
      await getArticleForReading(payload, slug, { locale: 'en', preview: true, user: former.user }),
    ).toBeUndefined()
    expect(await previewAs(slug, former)).toBe(false)

    const shown = await payload.find({
      collection: 'articles',
      where: { id: { equals: id } },
      draft: true,
      ...as(current),
    })
    expect(shown.docs[0]?.title).toBe(titleNow)
    expect(await previewAs(slug, current)).toBe(true)
    const theirs = await payload.findVersions({
      collection: 'articles',
      where: { parent: { equals: id } },
      ...as(current),
    })
    expect(theirs.docs.length).toBeGreaterThan(0)
    const currentGraphql = await graphql(
      `{ Article(id: ${id}, draft: true) { title } versionsArticles(where: { parent: { equals: ${id} } }) { docs { id } } }`,
      current,
    )
    expect(currentGraphql.data?.Article).toEqual({ title: titleNow })
    expect(
      (currentGraphql.data?.versionsArticles as { docs: unknown[] }).docs.length,
    ).toBeGreaterThan(0)
  })

  it('writes nothing: no message, no note, no approval', async () => {
    for (const json of [
      { article: id, body: 'Still here?' },
      { article: id, body: 'A note', visibility: 'internal' },
    ]) {
      expect((await post('thread-events/message', json, former)).status).toBe(403)
    }
    expect(
      (await post('thread-reviewers/approve', { collection: 'articles', id, version: 2 }, former))
        .status,
    ).toBe(403)
    expect(
      (await post('thread-events/message', { article: id, body: 'Seen' }, current)).status,
    ).toBe(201)
  })

  it('marks the closing event read, and a later event is as unknown as a missing one', async () => {
    const mark = (event: number, who: Session) =>
      post('thread-reads/mark', { article: id, event }, who)
    expect((await inboxBadge(payload, former.user)).count).toBeGreaterThan(0)
    const later = await mark(roundTwo.note, former)
    const missing = await mark(2_000_000_000, former)
    expect(later.status).toBe(400)
    expect(missing.status).toBe(400)
    expect(await later.json()).toEqual(await missing.json())
    expect((await mark(closing.id, former)).status).toBe(200)
    expect((await mark(roundTwo.note, current)).status).toBe(200)
  })

  it('catches up to the closing event only', async () => {
    const since = (who: Session, after: { at: string; id: number } | null) =>
      threadSince({ payload, user: who.user, locale: 'en', collection: 'articles', id, after })
    const fromStart = await since(former, null)
    expect(fromStart).not.toBe('refused')
    expect((fromStart as { id: string }[]).map((event) => Number(event.id))).toEqual(
      (await eventIds(id, admin)).filter((event) => event <= closing.id),
    )
    expect(await since(former, closing)).toEqual([])
    expect(((await since(current, closing)) as unknown[]).length).toBeGreaterThan(0)
  })

  it('gets no live event of the new round', async () => {
    await wiresFor(id)
    expect((await post('thread-events/message', { article: id, body: 'Live' }, owner)).status).toBe(
      201,
    )
    const [wire] = await wiresFor(id)
    expect(wire?.recipients).toContain(current.user.id)
    expect(wire?.recipients).not.toContain(former.user.id)
  })

  it('sees the round as it closed in the Inbox, read only', async () => {
    const thread = await threadIn(former, id)
    expect(thread).toBeDefined()
    expect(thread!.title).toBe(titleAtClose)
    expect(thread!.events.every((event) => Number(event.id) <= closing.id)).toBe(true)
    expect(thread!.events.map((event) => ('body' in event ? event.body : null))).toContain(
      'Round one note',
    )
    expect(thread!.reviewers).toHaveLength(1)
    expect(thread!.reviewers[0]).toMatchObject({ approvedVersion: 1 })
    expect(thread!.links).toMatchObject({ dashboard: null, preview: null })
    expect(thread!.decision).toMatchObject({
      canDecide: false,
      canSend: false,
      canWithdraw: false,
      copy: null,
      canAssignReviewers: false,
      canInitialApprove: false,
      initialApproval: null,
      canWriteInternalNote: false,
    })
    expect(writesThread(thread!.decision)).toBe(false)

    const now = await threadIn(current, id)
    expect(now!.title).toBe(titleNow)
    expect(now!.events.map((event) => Number(event.id))).toContain(roundTwo.note)
    expect(writesThread(now!.decision)).toBe(true)
  })

  it('counts on the badge only while the closed round is unread', async () => {
    await post('thread-reads/mark', { article: id, event: closing.id }, former)
    expect((await inboxBadge(payload, former.user)).count).toBe(0)
    expect((await inboxBadge(payload, current.user)).count).toBeGreaterThan(0)
  })
})

describe('a former reviewer who later owns the document', () => {
  it('reads no internal note of the round they reviewed', async () => {
    const owners = (authors: number[]) =>
      payload.update({
        collection: 'articles',
        id,
        data: { authors },
        draft: true,
        overrideAccess: true,
        depth: 0,
      })
    const bodies = async () =>
      (
        await payload.find({
          collection: 'thread-events',
          where: { article: { equals: id } },
          pagination: false,
          ...as(former),
        })
      ).docs.map((event) => event.body)
    expect(await bodies()).toContain('Round one note')
    const note = (
      await payload.find({
        collection: 'thread-events',
        where: { and: [{ article: { equals: id } }, { body: { equals: 'Round one note' } }] },
        depth: 0,
        overrideAccess: true,
      })
    ).docs[0]!.id

    await owners([Number(owner.user.person), Number(former.user.person)])
    try {
      expect(await bodies()).toContain('Round one reply')
      expect(await bodies()).not.toContain('Round one note')
      expect(await restEventIds(id, former)).not.toContain(note)
      const thread = await threadIn(former, id)
      expect(thread!.events.map((event) => Number(event.id))).not.toContain(note)
      expect((await post('thread-reads/mark', { article: id, event: note }, former)).status).toBe(
        400,
      )
    } finally {
      await owners([Number(owner.user.person)])
    }
  })
})

describe('a later closed round', () => {
  it('shows only its own reviewers, closes the thread to removals, and stays when its copy is pruned', async () => {
    const article = await trustedWrites(payload, track).create('articles', {
      title: uniq('Two rounds'),
      slug: uniq('two-rounds'),
      authors: [Number(owner.user.person)],
      tier: 'owner',
      review: { status: 'draft' },
    })
    const status = (value: 'submitted' | 'draft') =>
      payload.update({
        collection: 'articles',
        id: article,
        data: { review: { status: value } },
        ...as(owner),
      })
    await status('submitted')
    expect((await assign(article, former)).status).toBe(201)
    await status('draft')
    await status('submitted')
    expect((await assign(article, current)).status).toBe(201)
    expect((await threadIn(admin, article))!.decision.canAssignReviewers).toBe(true)
    await status('draft')
    expect((await threadIn(admin, article))!.decision.canAssignReviewers).toBe(false)

    const theirs = await threadIn(current, article)
    expect(theirs!.reviewers).toHaveLength(1)
    expect(theirs!.reviewers).toEqual([
      expect.objectContaining({ name: (await threadIn(admin, article))!.reviewers[0]!.name }),
    ])
    expect((await threadIn(former, article))!.reviewers).toHaveLength(1)

    await payload.db.deleteVersions({
      collection: 'articles',
      where: { parent: { equals: article } },
    })
    const pruned = await threadIn(current, article)
    expect(pruned).toBeDefined()
    expect(pruned!.title).toBe('')
  })
})

describe('a former reviewer of a course', () => {
  it('reads no session of the course after the close, and the Inbox still shows the round', async () => {
    const title = uniq('Closed course')
    const course = await trustedWrites(payload, track).create('courses', {
      title,
      slug: uniq('closed-course'),
      course_type: 'THEMATIC',
      description: richText('What we read.'),
      tier: 'owner',
      fellows: [Number(owner.user.person)],
      review: { status: 'draft' },
    })
    track(
      'sessions',
      await payload.create({
        collection: 'sessions',
        data: {
          course,
          title: 'Closed course session',
          meetings: [{ date: '2036-10-05', start_time: '10:00', end_time: '12:00' }],
        },
        overrideAccess: true,
      }),
    )
    const status = (value: 'submitted' | 'draft') =>
      payload.update({
        collection: 'courses',
        id: course,
        data: { review: { status: value } },
        user: owner.user,
        overrideAccess: true,
        depth: 0,
      })
    await status('submitted')
    expect(
      (
        await post(
          'thread-reviewers/assign',
          { collection: 'courses', id: course, userId: former.user.id },
          admin,
        )
      ).status,
    ).toBe(201)
    const sessionsOf = async () =>
      (
        await payload.find({
          collection: 'sessions',
          where: { course: { equals: course } },
          ...as(former),
        })
      ).docs.length
    expect(await sessionsOf()).toBe(1)
    await status('draft')
    expect(await sessionsOf()).toBe(0)
    const draft = await payload.find({
      collection: 'courses',
      where: { id: { equals: course } },
      draft: true,
      ...as(former),
    })
    expect(draft.docs).toEqual([])
    const thread = await threadIn(former, course, 'courses')
    expect(thread?.title).toBe(title)
    expect(writesThread(thread!.decision)).toBe(false)
  })
})

describe('a new round for the former reviewer', () => {
  it('is a candidate again, a new assignment opens the whole thread, and unassign deletes the row', async () => {
    const found = await rest(
      'GET',
      `thread-reviewers/candidates?${new URLSearchParams({ q: former.email, collection: 'articles', id: String(id) })}`,
      { token: admin.token },
    )
    const { candidates } = (await found.json()) as { candidates: { id: number }[] }
    expect(candidates.map((candidate) => candidate.id)).toEqual([former.user.id])

    expect((await assign(id, former)).status).toBe(201)
    const row = await payload.find({
      collection: 'thread-reviewers',
      where: { and: [{ article: { equals: id } }, { user: { equals: former.user.id } }] },
      depth: 0,
      overrideAccess: true,
    })
    expect(row.docs).toHaveLength(1)
    expect(row.docs[0]).toMatchObject({ ended_at: null, ended_event_id: null, approved_at: null })
    expect(await eventIds(id, former)).toContain(roundTwo.note)

    expect(
      (
        await post(
          'thread-reviewers/unassign',
          { collection: 'articles', id, userId: former.user.id },
          admin,
        )
      ).status,
    ).toBe(200)
    const gone = await payload.find({
      collection: 'thread-reviewers',
      where: { and: [{ article: { equals: id } }, { user: { equals: former.user.id } }] },
      depth: 0,
      overrideAccess: true,
    })
    expect(gone.docs).toEqual([])
    const left = await eventIds(id, former).catch((error: { status?: number }) => {
      expect(error.status).toBe(403)
      return []
    })
    expect(left).toEqual([])
  })
})

describe('a round that closes while the Inbox loads', () => {
  it('shows the former reviewer no draft saved after the close', async () => {
    const late = uniq('Saved after the close')
    const article = await trustedWrites(payload, track).create('articles', {
      title: uniq('Open title'),
      slug: uniq('closing'),
      authors: [Number(owner.user.person)],
      tier: 'owner',
      review: { status: 'draft' },
    })
    const openTitle = (
      await payload.findByID({ collection: 'articles', id: article, draft: true, depth: 0 })
    ).title
    const write = (data: Record<string, unknown>, draft?: boolean) =>
      payload.update({ collection: 'articles', id: article, data, draft, ...as(owner) })
    await write({ review: { status: 'submitted' } })
    expect((await assign(article, former)).status).toBe(201)

    let closed = false
    const closeBeforeTheDraftRead: CollectionBeforeOperationHook = async ({ args, operation }) => {
      if (closed || operation !== 'read' || !('draft' in args) || args.draft !== true) return
      closed = true
      await write({ review: { status: 'draft' } })
      await write({ title: late }, true)
    }
    const { hooks } = payload.collections.articles.config
    hooks.beforeOperation.push(closeBeforeTheDraftRead)
    const during = await threadIn(former, article).finally(() => {
      hooks.beforeOperation.splice(hooks.beforeOperation.indexOf(closeBeforeTheDraftRead), 1)
    })

    expect(closed).toBe(true)
    expect(during).toBeUndefined()
    expect((await threadIn(former, article))?.title).toBe(openTitle)
  })
})
