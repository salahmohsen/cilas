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
import { createPayloadSource } from './payload-source'

const inbox = resendInbox()
mockNetwork(inbox.handler, ...localServices)

const { track, cleanup } = createTracker()
let payload: Payload
let admin: User
let owner: User
let other: User
let articleId: number
let publicationId: number

const login = async (key: 'admin' | 'fellow' | 'student', name: string) => {
  const made = await account(payload, track, key, name)
  const { user } = await payload.login({
    collection: 'users',
    data: { email: made.email, password: made.password },
    depth: 0,
  })
  return user!
}

const move = (
  collection: 'articles' | 'courses' | 'publications',
  id: number,
  user: User,
  status: string,
  review_note?: string,
) =>
  payload.update({
    collection,
    id,
    data: { review: { status, review_note } } as never,
    user,
    overrideAccess: false,
    depth: 0,
  })

const load = (user: User) =>
  createPayloadSource({ payload, user, locale: 'en', now: new Date() }).load()

beforeAll(async () => {
  payload = await getPayload({ config })
  admin = await login('admin', 'source-admin')
  owner = await login('student', 'source-owner')
  other = await login('student', 'source-other')
  const writes = trustedWrites(payload, track)
  articleId = await writes.create('articles', {
    title: uniq('Source article'),
    slug: uniq('source-article'),
    authors: [Number(owner.person)],
    tier: 'owner',
    review: { status: 'draft' },
  })
  await move('articles', articleId, owner, 'submitted')
  await move('articles', articleId, admin, 'changes_requested', 'Please shorten it.')
  publicationId = track(
    'publications',
    await payload.create({
      collection: 'publications',
      data: {
        title: uniq('Source publication'),
        slug: uniq('source-publication'),
        kind: 'research',
        editors: [Number(owner.person)],
        review: { status: 'draft' },
      } as never,
      overrideAccess: true,
    }),
  ).id
  await move('publications', publicationId, owner, 'submitted')
})

afterAll(async () => {
  if (!payload) return
  await cleanup(payload)
  await payload.destroy()
})

const key = (collection: string, id: number) => `review:${collection}:${id}`

describe('the Payload Inbox source', () => {
  it('an admin may decide, with the tiers of the collection, and does not own the item', async () => {
    const data = await load(admin)
    expect(data.viewer.side).toBe('admin')
    const article = data.threads[key('articles', articleId)]!
    expect(article.decision).toMatchObject({
      canDecide: true,
      canSend: false,
      tiers: ['community', 'public'],
      defaultTier: 'community',
    })
    expect(article.type).toBe('article')
    expect(article.owners).toHaveLength(1)
    expect(article.events.map(({ kind }) => kind)).toEqual(['change', 'message'])
    expect(article.events[0]).toMatchObject({
      kind: 'change',
      source: 'owner-send',
      version: 1,
      parts: [{ op: 'submission', requestedTier: 'community' }],
    })
    expect(article.events[1]).toMatchObject({ kind: 'message', body: 'Please shorten it.' })
    expect(article.events[1]!.actor.side).toBe('admin')
    const publication = data.threads[key('publications', publicationId)]!
    expect(publication.decision.tiers).toEqual([])
    expect(publication.decision.defaultTier).toBeNull()
    const row = data.rows.find((entry) => entry.key === key('articles', articleId))
    expect(row).toMatchObject({ nature: 'thread', status: 'discussion', canDecide: true })
  })

  it('the owner sends and withdraws, never decides, and reads only own threads', async () => {
    const data = await load(owner)
    const article = data.threads[key('articles', articleId)]!
    expect(article.decision).toMatchObject({
      canDecide: false,
      canSend: true,
      tiers: [],
      cycles: null,
    })
    expect(Object.keys(data.threads).sort()).toEqual(
      [key('articles', articleId), key('publications', publicationId)].sort(),
    )
  })

  it('a reader who owns nothing sees no thread, and an owner who loses the item loses it here', async () => {
    const stranger = await load(other)
    expect(stranger.rows).toEqual([])
    expect(stranger.threads).toEqual({})
    const writes = trustedWrites(payload, track)
    const moved = await writes.create('articles', {
      title: uniq('Source handover'),
      slug: uniq('source-handover'),
      authors: [Number(owner.person)],
      tier: 'owner',
      review: { status: 'draft' },
    })
    await move('articles', moved, owner, 'submitted')
    expect(Object.keys((await load(owner)).threads)).toContain(key('articles', moved))
    await writes.edit('articles', moved, { authors: [Number(other.person)] })
    expect(Object.keys((await load(owner)).threads)).not.toContain(key('articles', moved))
    expect(Object.keys((await load(other)).threads)).toContain(key('articles', moved))
  })

  it('unread comes from thread-reads: other people after the last read event', async () => {
    const before = await load(owner)
    const events = before.threads[key('articles', articleId)]!.events
    expect(before.threads[key('articles', articleId)]!.lastReadEventId).toBeNull()
    expect(before.rows.find((row) => row.key === key('articles', articleId))).toMatchObject({
      unread: 1,
    })

    await payload.create({
      collection: 'thread-reads',
      data: {
        user: owner.id,
        article: articleId,
        last_read_event: Number(events.at(-1)!.id),
      } as never,
      user: owner,
      overrideAccess: false,
    })
    const after = await load(owner)
    expect(after.threads[key('articles', articleId)]!.lastReadEventId).toBe(events.at(-1)!.id)
    expect(after.rows.find((row) => row.key === key('articles', articleId))).toMatchObject({
      unread: 0,
    })
    const adminRows = (await load(admin)).rows
    expect(adminRows.find((row) => row.key === key('articles', articleId))).toMatchObject({
      unread: 1,
    })
  })

  it('a course thread: its fellows own it, an admin gets the cycles to approve into', async () => {
    const place = track(
      'places',
      await payload.create({
        collection: 'places',
        data: { name: 'Source place', slug: uniq('source-place'), city: uniq('Sourceville') },
        overrideAccess: true,
      }),
    ).id
    const fellow = await login('fellow', 'source-fellow')
    const cycle = track(
      'cycles',
      await payload.create({
        collection: 'cycles',
        data: {
          season: 'spring',
          start_year: 2037,
          place,
          start_date: '2037-03-04',
        },
        overrideAccess: true,
      }),
    ).id
    const courseId = await trustedWrites(payload, track).create('courses', {
      title: uniq('Source course'),
      slug: uniq('source-course'),
      course_type: 'THEMATIC',
      tier: 'owner',
      cycle,
      registration: { mode: 'closed' },
      fellows: [Number(fellow.person)],
      review: { status: 'draft' },
    })
    await move('courses', courseId, fellow, 'submitted')
    const course = key('courses', courseId)

    const asOwner = (await load(fellow)).threads[course]!
    expect(asOwner.type).toBe('course')
    expect(asOwner.owners).toHaveLength(1)
    expect(asOwner.decision).toMatchObject({ canDecide: false, canSend: true, cycles: null })

    const asAdmin = (await load(admin)).threads[course]!
    expect(asAdmin.decision).toMatchObject({ canDecide: true, canSend: false })
    expect(asAdmin.decision.cycles?.map(({ id }) => id)).toContain(String(cycle))
    expect(Object.keys((await load(other)).threads)).not.toContain(course)
  })

  it('a thread payload carries no email and no account id, as a name or as a value', async () => {
    for (const user of [admin, owner]) {
      const data = await load(user)
      const text = JSON.stringify(data)
      expect(text).not.toContain('@cilas.test')
      expect(text).not.toMatch(/"(email|account|user)":/)
      expect(text).not.toMatch(/account:/)
      expect(data.viewer.id).toMatch(/^person-\d+$/)
    }
  })
})

describe('the Payload Inbox source: stored change parts', () => {
  it('shows the parts the save stored on a dashboard edit, one find for every event', async () => {
    const id = await trustedWrites(payload, track).create('articles', {
      title: uniq('Source parts'),
      slug: uniq('source-parts'),
      authors: [Number(owner.person)],
      tier: 'owner',
      review: { status: 'draft' },
    })
    await move('articles', id, owner, 'submitted')
    await payload.update({
      collection: 'articles',
      id,
      data: { title: 'Admin title' } as never,
      locale: 'en',
      draft: true,
      user: admin,
      overrideAccess: false,
      depth: 0,
    })
    const thread = (await load(admin)).threads[key('articles', id)]!
    const edit = thread.events.find(
      (event) => event.kind === 'change' && event.source === 'dashboard-edit',
    )
    expect(edit && edit.kind === 'change' ? edit.parts : null).toEqual([
      expect.objectContaining({ op: 'title', to: 'Admin title' }),
    ])
  })
})
