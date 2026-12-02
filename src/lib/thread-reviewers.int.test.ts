import { draftMode } from 'next/headers'
import pg from 'pg'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { getArticleForReading } from '@/api/articles.api'
import { GET as preview } from '@/app/(frontend)/api/preview/route'
import config from '@/payload.config'
import type { User } from '@/payload-types'

import { localServices } from '../../testing/local-services.test-utils'
import { mockNetwork } from '../../testing/msw-node.test-utils'
import { runInRequest } from '../../testing/next-request.test-utils'
import { createTracker, uniq } from '../../testing/payload.fixture'
import { rest } from '../../testing/payload-rest.test-utils'
import { trustedWrites } from '../../testing/portal-lists.fixture'
import { account } from '../../testing/portal.fixture'
import { navigationOutcome } from '../../testing/redirect.test-utils'
import { resendInbox } from '../../testing/resend.test-utils'
import { siteOrigin } from './origin'
import { inboxPath } from './reviewed-collections'
import { NOTIFICATION_CHANNEL, type ThreadWire } from './realtime/events'
import { CANDIDATES_MAX } from './thread-reviewers'

const inbox = resendInbox()
mockNetwork(inbox.handler, ...localServices)

const { track, cleanup } = createTracker()
let payload: Payload
let listener: pg.Client
const heard: ThreadWire[] = []

type Session = { user: User; token: string; email: string; password: string }
let admin: Session
let owner: Session
let reviewer: Session
let second: Session
let other: Session

const session = async (key: 'admin' | 'student', name: string) => {
  const made = await account(payload, track, key, name)
  const { user, token } = await payload.login({
    collection: 'users',
    data: { email: made.email, password: made.password },
    depth: 0,
  })
  if (!token || !user) throw new Error(`No session for ${made.email}`)
  return { user, token, email: made.email, password: made.password } satisfies Session
}

beforeAll(async () => {
  payload = await getPayload({ config })
  admin = await session('admin', 'rev-admin')
  owner = await session('student', 'rev-owner')
  reviewer = await session('student', 'rev-reviewer')
  second = await session('student', 'rev-second')
  other = await session('student', 'rev-other')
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

const threadArticle = async (label: string) => {
  const slug = uniq(label)
  const id = await trustedWrites(payload, track).create('articles', {
    title: uniq(label),
    slug,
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
  return { id, slug }
}

const threadCourse = async (label: string) => {
  const id = await trustedWrites(payload, track).create('courses', {
    title: uniq(label),
    slug: uniq(label),
    course_type: 'THEMATIC',
    tier: 'owner',
    fellows: [Number(owner.user.person)],
    review: { status: 'draft' },
  })
  track(
    'sessions',
    await payload.create({
      collection: 'sessions',
      data: {
        course: id,
        title: `${label} session`,
        meetings: [{ date: '2036-10-05', start_time: '10:00', end_time: '12:00' }],
      },
      overrideAccess: true,
    }),
  )
  await payload.update({
    collection: 'courses',
    id,
    data: { review: { status: 'submitted' } },
    user: owner.user,
    overrideAccess: true,
    depth: 0,
  })
  return id
}

const post = (path: string, json: unknown, who?: Session) =>
  rest('POST', path, { token: who?.token, json, headers: { Origin: siteOrigin() } })

const candidates = (id: number, q: string, who?: Session) =>
  rest(
    'GET',
    `thread-reviewers/candidates?${new URLSearchParams({ q, collection: 'articles', id: String(id) })}`,
    { token: who?.token },
  )

const assign = (id: number, userId: number, who: Session | null = admin) =>
  post('thread-reviewers/assign', { collection: 'articles', id, userId }, who ?? undefined)

const unassign = (id: number, userId: number, who: Session | null = admin) =>
  post('thread-reviewers/unassign', { collection: 'articles', id, userId }, who ?? undefined)

const approve = (id: number, who?: Session, version = 1) =>
  post('thread-reviewers/approve', { collection: 'articles', id, version }, who)

const as = (who: Session) => ({ user: who.user, overrideAccess: false, depth: 0 }) as const

const threadOf = async (id: number) =>
  (
    await payload.find({
      collection: 'thread-events',
      where: { article: { equals: id } },
      sort: ['at', 'id'],
      depth: 0,
      pagination: false,
      overrideAccess: true,
    })
  ).docs

const reach = async (id: number, who: Session) => {
  const [events, draft, versions] = await Promise.all([
    payload.find({ collection: 'thread-events', where: { article: { equals: id } }, ...as(who) }),
    payload.find({
      collection: 'articles',
      where: { id: { equals: id } },
      draft: true,
      ...as(who),
    }),
    payload
      .findVersions({ collection: 'articles', where: { parent: { equals: id } }, ...as(who) })
      .catch(() => ({ docs: [] })),
  ])
  return { events: events.docs.length, draft: draft.docs.length, versions: versions.docs.length }
}

const draftAs = (slug: string, who: Session) =>
  getArticleForReading(payload, slug, { locale: 'en', preview: true, user: who.user })

const previewAs = async (slug: string, who: Session) => {
  const { result } = await runInRequest(
    async () => ({
      outcome: await navigationOutcome(() =>
        preview(
          new Request(`http://localhost/api/preview?collection=articles&slug=${slug}&locale=en`),
        ),
      ),
      enabled: (await draftMode()).isEnabled,
    }),
    { headers: { authorization: `JWT ${who.token}` } },
  )
  return result
}

describe('reviewer search: GET /api/thread-reviewers/candidates', () => {
  it('an admin finds active accounts, bounded, with safe fields, never the readers of the thread', async () => {
    const { id } = await threadArticle('cand')
    const response = await candidates(id, '', admin)
    expect(response.status).toBe(200)
    const { candidates: found } = (await response.json()) as {
      candidates: Record<string, unknown>[]
    }
    expect(found.length).toBeLessThanOrEqual(CANDIDATES_MAX)
    for (const candidate of found)
      expect(Object.keys(candidate).sort()).toEqual(['email', 'id', 'name'])
    const ids = found.map((candidate) => candidate.id)
    expect(ids).not.toContain(admin.user.id)
    expect(ids).not.toContain(owner.user.id)

    const byEmail = await candidates(id, reviewer.email, admin)
    const { candidates: matched } = (await byEmail.json()) as { candidates: { id: number }[] }
    expect(matched.map((candidate) => candidate.id)).toEqual([reviewer.user.id])

    expect((await assign(id, reviewer.user.id)).status).toBe(201)
    const after = await candidates(id, reviewer.email, admin)
    expect(((await after.json()) as { candidates: unknown[] }).candidates).toEqual([])
  })

  it('refuses everyone who is not an admin: 403', async () => {
    const { id } = await threadArticle('cand-refused')
    await assign(id, reviewer.user.id)
    for (const who of [owner, reviewer, other, undefined]) {
      expect((await candidates(id, '', who)).status).toBe(403)
    }
  })
})

describe('assign and unassign', () => {
  it('only an admin assigns; a second reviewer is welcome and assigning again changes nothing', async () => {
    const { id } = await threadArticle('assign')
    for (const who of [owner, reviewer, other, null]) {
      expect((await assign(id, reviewer.user.id, who)).status).toBe(403)
    }
    expect((await assign(id, reviewer.user.id)).status).toBe(201)
    expect((await assign(id, reviewer.user.id)).status).toBe(200)
    expect((await assign(id, second.user.id)).status).toBe(201)
    const rows = await payload.find({
      collection: 'thread-reviewers',
      where: { article: { equals: id } },
      depth: 0,
      overrideAccess: true,
    })
    expect(rows.docs.map((row) => row.user).sort()).toEqual(
      [reviewer.user.id, second.user.id].sort(),
    )
    const events = (await threadOf(id)).filter((event) => event.kind === 'reviewer')
    expect(events.map((event) => [event.reviewer_move, event.reviewer, event.side])).toEqual([
      ['assigned', reviewer.user.id, 'admin'],
      ['assigned', second.user.id, 'admin'],
    ])
    const notes = await payload.find({
      collection: 'notifications',
      where: { recipient: { equals: reviewer.user.id }, kind: { equals: 'review_assigned' } },
      depth: 0,
      overrideAccess: true,
    })
    expect(notes.docs[0]?.link).toBe(inboxPath('articles', id))
  })

  it('refuses an admin or an owner as reviewer: they read the thread already', async () => {
    const { id } = await threadArticle('assign-refused')
    expect((await assign(id, admin.user.id)).status).toBe(400)
    expect((await assign(id, owner.user.id)).status).toBe(400)
  })

  it('only an admin unassigns', async () => {
    const { id } = await threadArticle('unassign-refused')
    await assign(id, reviewer.user.id)
    for (const who of [owner, reviewer, other, null]) {
      expect((await unassign(id, reviewer.user.id, who)).status).toBe(403)
    }
  })
})

describe('an assigned reviewer', () => {
  it('reads the thread, the draft and its versions, writes as reviewer and marks the thread read', async () => {
    const { id } = await threadArticle('reach')
    expect(await reach(id, reviewer)).toEqual({ events: 0, draft: 0, versions: 0 })
    await assign(id, reviewer.user.id)
    const seen = await reach(id, reviewer)
    expect(seen.events).toBeGreaterThan(0)
    expect(seen.draft).toBe(1)
    expect(seen.versions).toBeGreaterThan(0)

    const message = await post(
      'thread-events/message',
      { article: id, body: 'Looks good' },
      reviewer,
    )
    expect(message.status).toBe(201)
    const { doc } = (await message.json()) as { doc: { id: number; side: string } }
    expect(doc.side).toBe('reviewer')
    const mark = await post('thread-reads/mark', { article: id, event: doc.id }, reviewer)
    expect(mark.status).toBe(200)
  })

  it('reads no other unpublished document, edits nothing and never decides', async () => {
    const { id } = await threadArticle('isolated')
    const { id: elsewhere } = await threadArticle('isolated-other')
    await assign(id, reviewer.user.id)
    expect(await reach(elsewhere, reviewer)).toEqual({ events: 0, draft: 0, versions: 0 })
    await expect(
      payload.update({ collection: 'articles', id, data: { title: 'Changed' }, ...as(reviewer) }),
    ).rejects.toThrow()
    const decided = await rest('POST', `articles/${id}/review`, {
      token: reviewer.token,
      json: { to: 'approved', updatedAt: new Date().toISOString(), tier: 'community' },
      headers: { Origin: siteOrigin() },
    })
    expect(decided.status).toBe(403)
  })

  it('gives an initial approval that tells the admins and decides nothing', async () => {
    const { id } = await threadArticle('approve')
    expect((await approve(id, reviewer)).status).toBe(403)
    await assign(id, reviewer.user.id)
    for (const who of [owner, admin, other]) expect((await approve(id, who)).status).toBe(403)
    expect((await approve(id, reviewer, 2)).status).toBe(409)
    const approved = await approve(id, reviewer)
    expect(approved.status).toBe(200)
    const { doc } = (await approved.json()) as {
      doc: { approved_at: string | null; approved_version: number | null }
    }
    expect(doc.approved_at).toBeTruthy()
    expect(doc.approved_version).toBe(1)
    expect((await threadOf(id)).at(-1)).toMatchObject({
      kind: 'reviewer',
      reviewer_move: 'initial-approved',
      side: 'reviewer',
      version: 1,
    })
    const events = (await threadOf(id)).length
    expect((await approve(id, reviewer)).status).toBe(200)
    expect(await threadOf(id)).toHaveLength(events)
    const article = await payload.findByID({
      collection: 'articles',
      id,
      depth: 0,
      overrideAccess: true,
    })
    expect(article.review?.status).toBe('submitted')
    expect(article._status).not.toBe('published')
    const notes = await payload.find({
      collection: 'notifications',
      where: { recipient: { equals: admin.user.id }, kind: { equals: 'initially_approved' } },
      depth: 0,
      overrideAccess: true,
    })
    expect(notes.docs.length).toBeGreaterThan(0)
  })

  it('loses every read and write at once when unassigned', async () => {
    const { id } = await threadArticle('revoke')
    await assign(id, reviewer.user.id)
    expect((await unassign(id, reviewer.user.id)).status).toBe(200)
    expect(await reach(id, reviewer)).toEqual({ events: 0, draft: 0, versions: 0 })
    const message = await post(
      'thread-events/message',
      { article: id, body: 'Still here?' },
      reviewer,
    )
    expect(message.status).toBe(403)
    expect((await approve(id, reviewer)).status).toBe(403)
    expect((await threadOf(id)).at(-1)).toMatchObject({
      kind: 'reviewer',
      reviewer_move: 'unassigned',
      reviewer: reviewer.user.id,
    })
  })

  it('loses every read once the thread closes, a later draft and a new round included', async () => {
    const { id, slug } = await threadArticle('closed')
    await assign(id, reviewer.user.id)
    expect((await reach(id, reviewer)).draft).toBe(1)
    const asOwner = { user: owner.user, overrideAccess: false, depth: 0 } as const
    await payload.update({
      collection: 'articles',
      id,
      data: { review: { status: 'draft' } },
      ...asOwner,
    })
    const rows = await payload.find({
      collection: 'thread-reviewers',
      where: { article: { equals: id } },
      depth: 0,
      overrideAccess: true,
    })
    expect(rows.docs).toEqual([])
    await payload.update({
      collection: 'articles',
      id,
      data: { title: uniq('Private edit') },
      draft: true,
      ...asOwner,
    })
    expect(await reach(id, reviewer)).toEqual({ events: 0, draft: 0, versions: 0 })
    expect(await draftAs(slug, reviewer)).toBeUndefined()
    expect((await previewAs(slug, reviewer)).enabled).toBe(false)

    await payload.update({
      collection: 'articles',
      id,
      data: { review: { status: 'submitted' } },
      ...asOwner,
    })
    const note = await post(
      'thread-events/message',
      { article: id, body: 'Admins only', visibility: 'internal' },
      admin,
    )
    expect(note.status).toBe(201)
    expect(await reach(id, reviewer)).toEqual({ events: 0, draft: 0, versions: 0 })
    expect((await approve(id, reviewer, 2)).status).toBe(403)
  })

  it('reads the sessions of the assigned draft course only, until unassigned', async () => {
    const id = await threadCourse('course')
    const elsewhere = await threadCourse('course-other')
    const sessionsOf = async (course: number) =>
      (
        await payload.find({
          collection: 'sessions',
          where: { course: { equals: course } },
          ...as(reviewer),
        })
      ).docs.length
    expect(await sessionsOf(id)).toBe(0)
    expect(
      (
        await post(
          'thread-reviewers/assign',
          { collection: 'courses', id, userId: reviewer.user.id },
          admin,
        )
      ).status,
    ).toBe(201)
    expect(await sessionsOf(id)).toBe(1)
    expect(await sessionsOf(elsewhere)).toBe(0)
    await post(
      'thread-reviewers/unassign',
      { collection: 'courses', id, userId: reviewer.user.id },
      admin,
    )
    expect(await sessionsOf(id)).toBe(0)
  })
})

describe('live events and the preview', () => {
  it('reach assigned reviewers, the unassign event included, and stop after it', async () => {
    const { id } = await threadArticle('live')
    await wiresFor(id)
    await assign(id, reviewer.user.id)
    const [assigned] = await wiresFor(id)
    expect(assigned?.recipients).toEqual(
      expect.arrayContaining([admin.user.id, owner.user.id, reviewer.user.id]),
    )
    expect(assigned?.recipients).not.toContain(other.user.id)

    await unassign(id, reviewer.user.id)
    const [removed] = await wiresFor(id)
    expect(removed?.recipients).toContain(reviewer.user.id)
    expect(removed?.event).toMatchObject({ kind: 'reviewer', reviewerMove: 'unassigned' })
    expect(removed?.event?.body).toBeUndefined()

    await post('thread-events/message', { article: id, body: 'After' }, owner)
    const [after] = await wiresFor(id)
    expect(after?.recipients).not.toContain(reviewer.user.id)
  })

  it('lets a reviewer preview the assigned draft only, until unassigned', async () => {
    const { id, slug } = await threadArticle('preview')
    const { slug: elsewhere } = await threadArticle('preview-other')
    expect((await previewAs(slug, reviewer)).enabled).toBe(false)
    await assign(id, reviewer.user.id)
    const allowed = await previewAs(slug, reviewer)
    expect(allowed.outcome).toEqual({ redirect: expect.stringContaining(slug) })
    expect(allowed.enabled).toBe(true)
    expect(await draftAs(slug, reviewer)).toMatchObject({ draft: true })
    expect(await draftAs(elsewhere, reviewer)).toBeUndefined()
    const refused = await previewAs(elsewhere, reviewer)
    expect(refused.enabled).toBe(false)
    expect((refused.outcome as { returned?: Response }).returned?.status).toBe(404)
    await unassign(id, reviewer.user.id)
    expect(await draftAs(slug, reviewer)).toBeUndefined()
    const gone = await previewAs(slug, reviewer)
    expect(gone.enabled).toBe(false)
    expect([403, 404]).toContain((gone.outcome as { returned?: Response }).returned?.status)
  })
})
