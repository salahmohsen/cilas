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
import { latestVersionOf, readableLatestVersion } from './latest-version'
import { ownedDocuments } from './document-owners'
import type { ReviewState } from './review'
import { threadStatusFor } from './thread-write'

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
let newOwner: User

const session = async ({ email, password }: { email: string; password: string }) => {
  const { user, token } = await payload.login({
    collection: 'users',
    data: { email, password },
    depth: 0,
  })
  if (!token || !user) throw new Error(`No session for ${email}`)
  return { user, token }
}

beforeAll(async () => {
  payload = await getPayload({ config })
  ;({ user: admin, token: adminToken } = await session(
    await account(payload, track, 'admin', 'thread-admin'),
  ))
  ;({ user: owner, token: ownerToken } = await session(
    await account(payload, track, 'student', 'thread-owner'),
  ))
  ;({ user: other, token: otherToken } = await session(
    await account(payload, track, 'student', 'thread-other'),
  ))
  ;({ user: newOwner } = await session(await account(payload, track, 'student', 'thread-new')))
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

const move = (id: number, user: User, status: ReviewState, review_note?: string) =>
  payload.update({
    collection: 'articles',
    id,
    data: { review: { status, review_note } },
    user,
    overrideAccess: false,
    depth: 0,
  })

const threadOf = async (id: number) => {
  const { docs } = await payload.find({
    collection: 'thread-events',
    where: { article: { equals: id } },
    sort: ['at', 'id'],
    depth: 0,
    pagination: false,
    overrideAccess: true,
  })
  return docs
}

const reviewRowsOf = async (id: number) => {
  const { docs } = await payload.find({
    collection: 'review-events',
    where: { article: { equals: id } },
    depth: 0,
    pagination: false,
    overrideAccess: true,
  })
  return docs
}

const storedStatus = async (id: number) =>
  (
    await payload.db.findOne<{ id: number; thread_status?: string | null }>({
      collection: 'articles',
      where: { id: { equals: id } },
    })
  )?.thread_status ?? null

const idsFrom = async (response: Response) =>
  ((await response.json()).docs as { id: number }[] | undefined)?.map(({ id }) => id) ?? []

describe('thread events: the hook writes the thread with the review event', () => {
  it('writes each move to both tables and keeps thread_status as the events give it', async () => {
    const id = await draftArticle('thread-flow')
    await move(id, owner, 'submitted')
    await move(id, admin, 'changes_requested', '  Shorten it.  ')
    expect(await storedStatus(id)).toBe('discussion')
    await move(id, owner, 'submitted')
    await move(id, admin, 'approved')

    const events = await threadOf(id)
    expect(
      events.map(({ side, kind, source, status, body, note }) => ({
        side,
        kind,
        source: source ?? null,
        status: status ?? null,
        body: body ?? null,
        note: note ?? null,
      })),
    ).toEqual([
      { side: 'owner', kind: 'change', source: 'owner-send', status: null, body: null, note: null },
      {
        side: 'admin',
        kind: 'message',
        source: null,
        status: null,
        body: 'Shorten it.',
        note: null,
      },
      { side: 'owner', kind: 'change', source: 'owner-send', status: null, body: null, note: null },
      { side: 'admin', kind: 'status', source: null, status: 'published', body: null, note: null },
    ])
    expect(events).toHaveLength((await reviewRowsOf(id)).length)
    expect(events.every(({ actor }) => actor != null)).toBe(true)
    expect(await storedStatus(id)).toBe('published')
    expect(await threadStatusFor(await localReq(), 'articles', id)).toBe('published')
  })

  it('an owner withdrawal and an admin removal of a removal request are told apart', async () => {
    const id = await writePublishedArticle(
      writes().create,
      Number(owner.person),
      uniq('thread-removal'),
    )
    await writes().submit('articles', id, 'removal')
    await move(id, owner, 'draft')
    const withdrawn = (await threadOf(id)).at(-1)!
    expect([withdrawn.side, withdrawn.status]).toEqual(['owner', 'withdrawn'])

    await writes().submit('articles', id, 'removal')
    await move(id, admin, 'draft', 'Taken down as asked.')
    const removed = (await threadOf(id)).at(-1)!
    expect([removed.side, removed.status, removed.note]).toEqual([
      'admin',
      'removed',
      'Taken down as asked.',
    ])
    expect(await storedStatus(id)).toBe('removed')
  })

  it('a failed move writes neither a review event nor a thread event', async () => {
    const id = await draftArticle('thread-failed-move')
    await expect(move(id, owner, 'approved')).rejects.toThrow()
    expect(await reviewRowsOf(id)).toHaveLength(0)
    expect(await threadOf(id)).toHaveLength(0)
    expect(await storedStatus(id)).toBeNull()
  })
})

const localReq = async () => {
  const { createLocalReq } = await import('payload')
  return createLocalReq({}, payload)
}

describe('thread_status: one writer, no version', () => {
  const versionCount = async (id: number) =>
    (
      await payload.findVersions({
        collection: 'articles',
        where: { parent: { equals: id } },
        limit: 0,
        pagination: true,
        depth: 0,
      })
    ).totalDocs

  it('an owner draft save, an autosave and a restore leave it as it was', async () => {
    const id = await draftArticle('thread-status-stable')
    await move(id, owner, 'submitted')
    await move(id, admin, 'changes_requested', 'Please revise.')
    const before = await storedStatus(id)
    expect(before).toBe('discussion')
    const returned = (
      await payload.findVersions({
        collection: 'articles',
        where: {
          parent: { equals: id },
          'version.review.status': { equals: 'changes_requested' },
        },
        sort: '-id',
        limit: 1,
        depth: 0,
      })
    ).docs[0]!

    await payload.update({
      collection: 'articles',
      id,
      data: { title: uniq('thread-status-edit') },
      draft: true,
      user: owner,
      overrideAccess: false,
      depth: 0,
    })
    expect(await storedStatus(id)).toBe(before)
    await payload.update({
      collection: 'articles',
      id,
      data: { title: uniq('thread-status-autosave') },
      draft: true,
      autosave: true,
      user: owner,
      overrideAccess: false,
      depth: 0,
    })
    expect(await storedStatus(id)).toBe(before)
    await payload.restoreVersion({
      collection: 'articles',
      id: returned.id,
      user: owner,
      overrideAccess: false,
      depth: 0,
    })
    expect(await storedStatus(id)).toBe(before)
    expect(await threadOf(id)).toHaveLength(2)
  })

  it('writing it makes no version and moves no version time', async () => {
    const id = await draftArticle('thread-status-no-version')
    await move(id, owner, 'submitted')
    const versions = await versionCount(id)
    const { docs } = await payload.findVersions({
      collection: 'articles',
      where: { parent: { equals: id }, latest: { equals: true } },
      limit: 1,
      depth: 0,
    })
    const { syncThreadStatus } = await import('./thread-write')
    await syncThreadStatus(await localReq(), 'articles', id)
    expect(await versionCount(id)).toBe(versions)
    const after = await payload.findVersions({
      collection: 'articles',
      where: { parent: { equals: id }, latest: { equals: true } },
      limit: 1,
      depth: 0,
    })
    expect(after.docs[0]!.updatedAt).toBe(docs[0]!.updatedAt)
  })

  it('a client cannot write it, and it does not show in the review diff fields', async () => {
    const id = await draftArticle('thread-status-client')
    await move(id, owner, 'submitted')
    const body = new FormData()
    body.set('_payload', JSON.stringify({ thread_status: 'published' }))
    await rest('PATCH', `articles/${id}?draft=true`, { token: adminToken, body })
    expect(await storedStatus(id)).toBe('sent')
    const { REVIEWED_FIELDS } = await import('./reviewed-fields')
    for (const fields of Object.values(REVIEWED_FIELDS)) {
      expect(fields).not.toContain('thread_status')
    }
  })

  it('an anonymous reader neither reads nor filters on it; an admin reads it', async () => {
    const id = await writePublishedArticle(
      writes().create,
      Number(owner.person),
      uniq('thread-status-public'),
    )
    await payload.update({
      collection: 'articles',
      id,
      data: { review: { status: 'submitted', request: 'changes' } },
      user: owner,
      overrideAccess: false,
      depth: 0,
    })
    expect(await storedStatus(id)).toBe('edits')

    const anonymous = await rest('GET', `articles/${id}`)
    expect(anonymous.status).toBe(200)
    expect(await anonymous.json()).not.toHaveProperty('thread_status')
    const admins = await rest('GET', `articles/${id}`, { token: adminToken })
    expect(await admins.json()).toMatchObject({ thread_status: 'edits' })

    const filtered = await rest('GET', 'articles?where[thread_status][equals]=edits&depth=0')
    const found = filtered.ok ? await idsFrom(filtered) : []
    expect(found).not.toContain(id)
  })
})

describe('thread-events: who owns a document', () => {
  it('the REST rule and the document read rule agree when two versions tie as latest', async () => {
    const id = await draftArticle('thread-tied-latest', [
      Number(owner.person),
      Number(other.person),
    ])
    await move(id, owner, 'submitted')
    const req = await localReq()
    const older = await latestVersionOf(payload, 'articles', id, { req, overrideAccess: true })
    await payload.update({
      collection: 'articles',
      id,
      data: { authors: [Number(owner.person)] },
      user: admin,
      overrideAccess: false,
      depth: 0,
    })
    const newer = await latestVersionOf(payload, 'articles', id, { req, overrideAccess: true })
    expect(newer!.id).not.toBe(older!.id)
    await payload.db.pool.query(
      'UPDATE "_articles_v" SET latest = true, updated_at = $1 WHERE id = $2',
      [newer!.updatedAt, older!.id],
    )

    for (const user of [owner, other]) {
      const owned = await ownedDocuments(payload, req, Number(user.person))
      const readable = await readableLatestVersion(payload, 'articles', id, user, { req })
      expect(owned.articles.includes(id)).toBe(readable !== null)
    }
    const owned = await ownedDocuments(payload, req, Number(other.person))
    expect(owned.articles).not.toContain(id)
  })
})

describe('thread-events: who reads and writes', () => {
  it('admins read every thread; the owner reads the own thread; others are refused', async () => {
    const id = await draftArticle('thread-read-access')
    await move(id, owner, 'submitted')
    const path = `thread-events?where[article][equals]=${id}&depth=0`
    expect(await idsFrom(await rest('GET', path, { token: adminToken }))).toHaveLength(1)
    expect(await idsFrom(await rest('GET', path, { token: ownerToken }))).toHaveLength(1)
    expect((await rest('GET', path, { token: otherToken })).status).toBe(403)
    expect((await rest('GET', path)).status).toBe(403)
  })

  it('create, update and delete are refused over REST for every kind, also for an admin', async () => {
    const id = await draftArticle('thread-rest-writes')
    await move(id, owner, 'submitted')
    const [event] = await threadOf(id)
    for (const token of [adminToken, ownerToken, undefined]) {
      for (const kind of ['message', 'change', 'status']) {
        const response = await rest('POST', 'thread-events', {
          token,
          json: { article: id, kind, side: 'admin', at: new Date().toISOString(), body: 'x' },
        })
        expect([401, 403]).toContain(response.status)
      }
      const patch = await rest('PATCH', `thread-events/${event!.id}`, {
        token,
        json: { body: 'y' },
      })
      expect([401, 403]).toContain(patch.status)
      const remove = await rest('DELETE', `thread-events/${event!.id}`, { token })
      expect([401, 403]).toContain(remove.status)
    }
    expect(await threadOf(id)).toHaveLength(1)
  })

  it('the latest draft changes the owners: the removed owner loses the thread, the new one reads it', async () => {
    const id = await draftArticle('thread-owner-change')
    await move(id, owner, 'submitted')
    const path = `thread-events?where[article][equals]=${id}&depth=0`
    expect(await idsFrom(await rest('GET', path, { token: ownerToken }))).toHaveLength(1)

    await writes().edit('articles', id, { authors: [Number(newOwner.person)] })
    expect(await idsFrom(await rest('GET', path, { token: ownerToken }))).toEqual([])
    const read = (user: User) =>
      localReq().then((req) => readableLatestVersion(payload, 'articles', id, user, { req }))
    expect(await read(owner)).toBeNull()
    expect(await read(newOwner)).not.toBeNull()
    const owned = await localReq().then((req) =>
      ownedDocuments(payload, req, Number(newOwner.person)),
    )
    expect(owned.articles).toContain(id)
    const rows = await payload.find({
      collection: 'thread-events',
      where: { article: { equals: id } },
      user: newOwner,
      overrideAccess: false,
      depth: 0,
    })
    expect(rows.docs).toHaveLength(1)
  })
})

describe('thread-reads: own rows only', () => {
  it('an account writes and reads its own marker; it cannot see, move or fake another', async () => {
    const id = await draftArticle('thread-reads')
    await move(id, owner, 'submitted')
    await move(id, admin, 'changes_requested', 'Please revise.')
    const [first, second] = await threadOf(id)

    const created = await rest('POST', 'thread-reads', {
      token: ownerToken,
      json: { user: other.id, article: id, last_read_event: first!.id },
    })
    expect(created.status).toBe(201)
    const row = (await created.json()).doc as { id: number; user: number | { id: number } }
    expect(typeof row.user === 'object' ? row.user.id : row.user).toBe(owner.id)

    expect(await idsFrom(await rest('GET', 'thread-reads?depth=0', { token: ownerToken }))).toEqual(
      [row.id],
    )
    expect(await idsFrom(await rest('GET', 'thread-reads?depth=0', { token: otherToken }))).toEqual(
      [],
    )
    expect((await rest('GET', 'thread-reads')).status).toBe(403)
    const patched = await rest('PATCH', `thread-reads/${row.id}`, {
      token: otherToken,
      json: { last_read_event: second!.id },
    })
    expect([403, 404]).toContain(patched.status)
    const deleted = await rest('DELETE', `thread-reads/${row.id}`, { token: otherToken })
    expect([403, 404]).toContain(deleted.status)
    const updated = await rest('PATCH', `thread-reads/${row.id}`, {
      token: ownerToken,
      json: { last_read_event: second!.id },
    })
    expect(updated.status).toBe(200)
    const twice = await rest('POST', 'thread-reads', { token: ownerToken, json: { article: id } })
    expect(twice.status).toBeGreaterThanOrEqual(400)
    const stranger = await rest('POST', 'thread-reads', {
      token: otherToken,
      json: { article: id },
    })
    expect(stranger.status).toBe(403)
  })

  it('an event of another thread is refused as the last read', async () => {
    const id = await draftArticle('thread-reads-a')
    const elsewhere = await draftArticle('thread-reads-b')
    await move(id, owner, 'submitted')
    await move(elsewhere, owner, 'submitted')
    const [foreign] = await threadOf(elsewhere)
    const response = await rest('POST', 'thread-reads', {
      token: ownerToken,
      json: { article: id, last_read_event: foreign!.id },
    })
    expect(response.status).toBe(400)
  })
})

describe('thread collections: never public', () => {
  it('are absent from the llms.txt list', async () => {
    const { llmsOptions } = await import('@/plugins/llms')
    const slugs = (llmsOptions.collections ?? []).map(({ slug }) => slug)
    for (const slug of ['thread-events', 'thread-reads'] as const) {
      expect(slugs).not.toContain(slug)
    }
  })
})
