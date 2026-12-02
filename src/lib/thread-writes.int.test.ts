import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import type { User } from '@/payload-types'

import { localServices } from '../../testing/local-services.test-utils'
import { mockNetwork } from '../../testing/msw-node.test-utils'
import { createTracker, uniq } from '../../testing/payload.fixture'
import { rest } from '../../testing/payload-rest.test-utils'
import { trustedWrites, writePublishedArticle } from '../../testing/portal-lists.fixture'
import { account } from '../../testing/portal.fixture'
import { resendInbox } from '../../testing/resend.test-utils'
import { latestVersionOf } from './latest-version'
import { siteOrigin } from './origin'
import { ownerMove } from './owner-moves'
import { MESSAGE_MAX_LENGTH } from './thread-endpoints'

const inbox = resendInbox()
mockNetwork(inbox.handler, ...localServices)

const { track, cleanup } = createTracker()
let payload: Payload
let admin: User
let adminToken: string
let owner: User
let ownerToken: string
let other: User
let otherToken: string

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

beforeAll(async () => {
  payload = await getPayload({ config })
  ;({ user: admin, token: adminToken } = await session('admin', 'writes-admin'))
  ;({ user: owner, token: ownerToken } = await session('student', 'writes-owner'))
  ;({ user: other, token: otherToken } = await session('student', 'writes-other'))
})

afterAll(async () => {
  if (!payload) return
  await cleanup(payload)
  await payload.destroy()
})

const writes = () => trustedWrites(payload, track)

const draftArticle = (label: string, authors = [Number(owner.person)]) =>
  writes().create('articles', {
    title: uniq(label),
    slug: uniq(label),
    authors,
    tier: 'owner',
    review: { status: 'draft' },
  })

const asUser = (user: User) => ({ user, overrideAccess: false, depth: 0 }) as const

const threadArticle = async (label: string) => {
  const id = await draftArticle(label)
  await payload.update({
    collection: 'articles',
    id,
    data: { review: { status: 'submitted' } },
    ...asUser(owner),
  })
  return id
}

const messagesOf = async (id: number) =>
  (await threadOf(id)).filter((event) => event.kind === 'message')

const post = (
  path: string,
  json: unknown,
  { token, origin = siteOrigin() }: { token?: string; origin?: string | null } = {},
) =>
  rest('POST', path, {
    token,
    json,
    headers: origin === null ? {} : { Origin: origin },
  })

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

const readsOf = async (id: number, user: User) =>
  (
    await payload.find({
      collection: 'thread-reads',
      where: { and: [{ article: { equals: id } }, { user: { equals: user.id } }] },
      depth: 0,
      pagination: false,
      overrideAccess: true,
    })
  ).docs

const storedStatus = async (id: number) =>
  (
    await payload.db.findOne<{ id: number; thread_status?: string | null }>({
      collection: 'articles',
      where: { id: { equals: id } },
    })
  )?.thread_status ?? null

const idOf = (value: unknown) =>
  Number(typeof value === 'object' && value !== null ? (value as { id: number }).id : value)

describe('thread messages: POST /api/thread-events/message', () => {
  it('an admin and an owner write a message; the server sets actor, side and time', async () => {
    const id = await threadArticle('msg-ok')
    const forged = { actor: other.id, side: 'admin', at: '2001-01-01T00:00:00.000Z' }

    const fromOwner = await post(
      'thread-events/message',
      { article: id, body: '  Hello from the owner  ', ...forged },
      { token: ownerToken },
    )
    expect(fromOwner.status).toBe(201)
    const fromAdmin = await post(
      'thread-events/message',
      { article: id, body: 'Hello from an admin', kind: 'message', ...forged },
      { token: adminToken },
    )
    expect(fromAdmin.status).toBe(201)

    const messages = (await threadOf(id)).filter((event) => event.kind === 'message')
    expect(messages.map((m) => [m.side, idOf(m.actor), m.body])).toEqual([
      ['owner', owner.id, 'Hello from the owner'],
      ['admin', admin.id, 'Hello from an admin'],
    ])
    for (const message of messages) {
      expect(Date.now() - Date.parse(message.at)).toBeLessThan(60_000)
      expect(message.source ?? null).toBeNull()
    }
    expect(await storedStatus(id)).toBe('discussion')
  })

  it('a non-owner with a person, a removed owner and a signed-out request are refused', async () => {
    const id = await threadArticle('msg-denied')
    const json = { article: id, body: 'May I?' }
    expect((await post('thread-events/message', json, { token: otherToken })).status).toBe(403)
    expect((await post('thread-events/message', json)).status).toBe(401)

    await writes().edit('articles', id, { authors: [Number(other.person)] })
    expect((await post('thread-events/message', json, { token: ownerToken })).status).toBe(403)
    expect((await post('thread-events/message', json, { token: otherToken })).status).toBe(201)
    expect(await messagesOf(id)).toHaveLength(1)
  })

  it('a change or a status event, a missing document and a page of another site are refused', async () => {
    const id = await draftArticle('msg-kinds')
    for (const token of [adminToken, ownerToken]) {
      for (const kind of ['change', 'status']) {
        const response = await post(
          'thread-events/message',
          { article: id, kind, body: 'x', status: 'published', source: 'owner-send' },
          { token },
        )
        expect(response.status).toBe(400)
      }
    }
    expect(
      (
        await post(
          'thread-events/message',
          { article: id, body: 'x' },
          { token: ownerToken, origin: 'https://evil.example' },
        )
      ).status,
    ).toBe(403)
    expect(
      (
        await post(
          'thread-events/message',
          { article: id, body: 'x' },
          { token: ownerToken, origin: null },
        )
      ).status,
    ).toBe(403)
    expect(
      (
        await post(
          'thread-events/message',
          { article: 2_000_000_000, body: 'x' },
          { token: adminToken },
        )
      ).status,
    ).toBe(404)
    expect(
      (
        await post(
          'thread-events/message',
          { article: 2_000_000_000, body: 'x' },
          { token: otherToken },
        )
      ).status,
    ).toBe(403)
    expect(
      (
        await post(
          'thread-events/message',
          { article: id, course: id, body: 'x' },
          { token: adminToken },
        )
      ).status,
    ).toBe(400)
    expect(await threadOf(id)).toHaveLength(0)
  })

  it('an empty, a blank and an over-long body are refused; the longest one passes', async () => {
    const id = await threadArticle('msg-body')
    for (const body of ['', '   \n ', 'x'.repeat(MESSAGE_MAX_LENGTH + 1), undefined, 7]) {
      const response = await post(
        'thread-events/message',
        { article: id, body },
        { token: adminToken },
      )
      expect(response.status).toBe(400)
    }
    const longest = await post(
      'thread-events/message',
      { article: id, body: 'x'.repeat(MESSAGE_MAX_LENGTH) },
      { token: adminToken },
    )
    expect(longest.status).toBe(201)
    expect(await messagesOf(id)).toHaveLength(1)
  })

  it('a document that was never sent for review has no thread, so a message cannot open one', async () => {
    const id = await draftArticle('msg-no-thread')
    for (const token of [adminToken, ownerToken]) {
      const response = await post('thread-events/message', { article: id, body: 'Hi' }, { token })
      expect(response.status).toBe(409)
    }
    expect(await threadOf(id)).toHaveLength(0)
    expect(await storedStatus(id)).toBeNull()
  })

  it('a message has no update and no delete over REST, for an admin too', async () => {
    const id = await threadArticle('msg-immutable')
    const created = await post(
      'thread-events/message',
      { article: id, body: 'Final' },
      { token: adminToken },
    )
    const { doc } = (await created.json()) as { doc: { id: number } }
    for (const token of [adminToken, ownerToken]) {
      const patch = await rest('PATCH', `thread-events/${doc.id}`, {
        token,
        json: { body: 'Edited' },
      })
      expect([401, 403]).toContain(patch.status)
      const remove = await rest('DELETE', `thread-events/${doc.id}`, { token })
      expect([401, 403]).toContain(remove.status)
    }
    expect((await messagesOf(id)).map((event) => event.body)).toEqual(['Final'])
  })
})

describe('thread reads: POST /api/thread-reads/mark', () => {
  const mark = (token: string | undefined, id: number, event: number) =>
    post('thread-reads/mark', { article: id, event }, { token })

  it('writes twice for one row, 200 both times, keeps the newer event, never moves back', async () => {
    const id = await threadArticle('mark-upsert')
    for (const body of ['one', 'two', 'three']) {
      await post('thread-events/message', { article: id, body }, { token: adminToken })
    }
    const [first, second, third] = await messagesOf(id)

    const a = await mark(ownerToken, id, second!.id)
    expect(a.status).toBe(200)
    const b = await mark(ownerToken, id, second!.id)
    expect(b.status).toBe(200)
    expect(await readsOf(id, owner)).toHaveLength(1)

    const older = await mark(ownerToken, id, first!.id)
    expect(older.status).toBe(200)
    expect(idOf((await readsOf(id, owner))[0]!.last_read_event)).toBe(second!.id)

    const newer = await mark(ownerToken, id, third!.id)
    expect(newer.status).toBe(200)
    const rows = await readsOf(id, owner)
    expect(rows).toHaveLength(1)
    expect(idOf(rows[0]!.last_read_event)).toBe(third!.id)
    expect(idOf((await newer.json()).doc.last_read_event)).toBe(third!.id)
  })

  it('two marks at once make one row', async () => {
    const id = await threadArticle('mark-race')
    await post('thread-events/message', { article: id, body: 'one' }, { token: adminToken })
    const [event] = await threadOf(id)
    const answers = await Promise.all([
      mark(adminToken, id, event!.id),
      mark(adminToken, id, event!.id),
      mark(adminToken, id, event!.id),
    ])
    expect(answers.map((answer) => answer.status)).toEqual([200, 200, 200])
    expect(await readsOf(id, admin)).toHaveLength(1)
  })

  it('refuses a stranger, a signed-out request, an event of another thread and a mark by another site', async () => {
    const id = await threadArticle('mark-denied-a')
    const elsewhere = await threadArticle('mark-denied-b')
    await post('thread-events/message', { article: id, body: 'here' }, { token: adminToken })
    await post(
      'thread-events/message',
      { article: elsewhere, body: 'there' },
      { token: adminToken },
    )
    const [event] = await threadOf(id)
    const [foreign] = await threadOf(elsewhere)

    expect((await mark(otherToken, id, event!.id)).status).toBe(403)
    expect((await mark(undefined, id, event!.id)).status).toBe(401)
    expect((await mark(ownerToken, id, foreign!.id)).status).toBe(400)
    expect((await mark(ownerToken, id, 2_000_000_000)).status).toBe(400)
    expect(
      (
        await post(
          'thread-reads/mark',
          { article: id, event: event!.id },
          { token: ownerToken, origin: null },
        )
      ).status,
    ).toBe(403)
    expect(await readsOf(id, owner)).toHaveLength(0)
    expect(await readsOf(id, other)).toHaveLength(0)
  })
})

describe('the owner keeps editing while the admins review', () => {
  const submitted = async (label: string) => {
    const id = await draftArticle(label)
    await payload.update({
      collection: 'articles',
      id,
      data: { review: { status: 'submitted' } },
      ...asUser(owner),
    })
    return id
  }
  const changes = async (id: number) =>
    (await threadOf(id)).filter((event) => event.kind === 'change')
  const copy = async (id: number) => {
    const latest = await latestVersionOf(payload, 'articles', id, { overrideAccess: true })
    if (!latest) throw new Error('No version')
    return latest
  }

  it('a draft save on a submitted document is allowed, makes no event and keeps the status', async () => {
    const id = await submitted('flow-draft')
    expect(await changes(id)).toHaveLength(1)
    const edited = await payload.update({
      collection: 'articles',
      id,
      data: { title: 'Edited while submitted' },
      draft: true,
      ...asUser(owner),
    })
    expect(edited.title).toBe('Edited while submitted')
    await payload.update({
      collection: 'articles',
      id,
      data: { title: 'Autosaved while submitted' },
      draft: true,
      autosave: true,
      ...asUser(owner),
    })
    const stored = await payload.findByID({
      collection: 'articles',
      id,
      draft: true,
      overrideAccess: true,
      depth: 0,
    })
    expect(stored.review?.status).toBe('submitted')
    expect(stored.title).toBe('Autosaved while submitted')
    expect(await changes(id)).toHaveLength(1)
    expect(await storedStatus(id)).toBe('sent')
  })

  it('"Send new version" while submitted is the next owner change, with what it changed', async () => {
    const id = await submitted('flow-send')
    await payload.update({
      collection: 'articles',
      id,
      data: { title: 'Second title' },
      draft: true,
      ...asUser(owner),
    })
    const result = await ownerMove(payload, owner, { collection: 'articles', id }, { move: 'send' })
    expect(result).toEqual({ ok: true })
    const sent = await changes(id)
    expect(sent).toHaveLength(2)
    expect(sent[1]).toMatchObject({ source: 'owner-send', side: 'owner' })
    expect(idOf(sent[1]!.actor)).toBe(owner.id)
    expect(JSON.stringify(sent[1]!.parts)).toContain('Second title')
    expect(await storedStatus(id)).toBe('sent')
    expect((await copy(id)).version.review?.status).toBe('submitted')

    await post('thread-events/message', { article: id, body: 'Question' }, { token: adminToken })
    await ownerMove(payload, owner, { collection: 'articles', id }, { move: 'send' })
    expect(await changes(id)).toHaveLength(3)
    expect(await storedStatus(id)).toBe('discussion')
  })

  it('a plain save never counts as a send, whatever it carries', async () => {
    const id = await submitted('flow-not-send')
    await payload.update({
      collection: 'articles',
      id,
      data: { title: 'Plain', review: { status: 'submitted' } },
      ...asUser(owner),
    })
    expect(await changes(id)).toHaveLength(1)
  })

  it('an admin decision after the owner edit applies to the latest version; a decision on the older copy is stale', async () => {
    const id = await submitted('flow-decide')
    const before = (await copy(id)).updatedAt
    await payload.update({
      collection: 'articles',
      id,
      data: { title: 'Final title' },
      draft: true,
      ...asUser(owner),
    })
    const decide = (updatedAt: string) =>
      rest('POST', `articles/${id}/review`, {
        token: adminToken,
        json: { to: 'approved', updatedAt, tier: 'community' },
        headers: { Origin: siteOrigin() },
      })
    const stale = await decide(before)
    expect(stale.status).toBe(409)
    expect(await stale.json()).toEqual({ error: 'stale' })

    const approved = await decide((await copy(id)).updatedAt)
    expect(approved.status).toBe(200)
    const published = await payload.findByID({
      collection: 'articles',
      id,
      overrideAccess: true,
      depth: 0,
    })
    expect(published._status).toBe('published')
    expect(published.title).toBe('Final title')
    expect((await threadOf(id)).at(-1)).toMatchObject({ kind: 'status', status: 'published' })
  })

  it('an owner still cannot decide, or move a decided draft that was never published', async () => {
    const id = await submitted('flow-owner-decides')
    await expect(
      payload.update({
        collection: 'articles',
        id,
        data: { review: { status: 'approved' } },
        ...asUser(owner),
      }),
    ).rejects.toThrow(/Only an admin/)
    await payload.update({
      collection: 'articles',
      id,
      data: { review: { status: 'rejected', review_note: 'No.' } },
      ...asUser(admin),
    })
    await expect(
      payload.update({
        collection: 'articles',
        id,
        data: { title: 'After the decline' },
        draft: true,
        ...asUser(owner),
      }),
    ).rejects.toThrow(/Only an admin can change it now/)
  })

  it('a pending removal request stays frozen until the owner withdraws it', async () => {
    const id = await writePublishedArticle(
      writes().create,
      Number(owner.person),
      uniq('flow-removal'),
    )
    const asked = await ownerMove(
      payload,
      owner,
      { collection: 'articles', id },
      { move: 'requestRemoval' },
    )
    expect(asked).toEqual({ ok: true })
    await expect(
      payload.update({
        collection: 'articles',
        id,
        data: { title: 'Edit during removal' },
        ...asUser(owner),
      }),
    ).rejects.toThrow(/removal of this article waits/)
    expect(
      await ownerMove(payload, owner, { collection: 'articles', id }, { move: 'send' }),
    ).toEqual({ ok: false, reason: 'refused' })
  })

  it('a live document: the owner edits the submitted copy and sends it; the site shows the live row', async () => {
    const id = await writePublishedArticle(writes().create, Number(owner.person), uniq('flow-live'))
    const liveTitle = (
      await payload.findByID({ collection: 'articles', id, overrideAccess: true, depth: 0 })
    ).title
    await writes().edit('articles', id, { title: `${liveTitle}, edited` })
    expect(
      await ownerMove(payload, owner, { collection: 'articles', id }, { move: 'send' }),
    ).toEqual({ ok: true })
    const before = (await changes(id)).length
    await payload.update({
      collection: 'articles',
      id,
      data: { title: 'Edited again' },
      ...asUser(owner),
    })
    expect(await changes(id)).toHaveLength(before)
    expect(
      await ownerMove(payload, owner, { collection: 'articles', id }, { move: 'send' }),
    ).toEqual({ ok: true })
    expect(await changes(id)).toHaveLength(before + 1)
    const site = await payload.findByID({
      collection: 'articles',
      id,
      draft: false,
      overrideAccess: true,
      depth: 0,
    })
    expect(site.title).toBe(liveTitle)
  })
})
