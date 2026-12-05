import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import config from '@/payload.config'
import type { User } from '@/payload-types'

import { localServices } from '../../../testing/local-services.test-utils'
import { mockNetwork } from '../../../testing/msw-node.test-utils'
import { createTracker, uniq } from '../../../testing/payload.fixture'
import { rest } from '../../../testing/payload-rest.test-utils'
import { trustedWrites } from '../../../testing/portal-lists.fixture'
import { account } from '../../../testing/portal.fixture'
import { richText } from '../../../testing/rich-text.fixture'
import { resendInbox } from '../../../testing/resend.test-utils'
import { ownerMove } from '@/lib/owner-moves'
import { siteOrigin } from '@/lib/origin'

import { documentLinks } from '@/lib/document-href'

import { inboxBadge } from './inbox-badge'
import { createPayloadSource } from './payload-source'
import { badgeCount } from './thread-model'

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
    expect(row).toMatchObject({ nature: 'thread', status: 'discussion', waitsOnViewer: true })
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
      overrideAccess: true,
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
      description: richText('What we read.'),
      tier: 'owner',
      cycle,
      registration: { mode: 'closed' },
      fellows: [Number(fellow.person)],
      review: { status: 'draft' },
    })
    track(
      'sessions',
      await payload.create({
        collection: 'sessions',
        data: { course: courseId, title: 'Source session' },
        overrideAccess: true,
      }),
    )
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
      const reviewerAccounts = Object.values(data.threads).flatMap(({ reviewers }) =>
        reviewers.map(({ account }) => account),
      )
      if (user === owner) expect(reviewerAccounts.every((account) => account === null)).toBe(true)
      const text = JSON.stringify(data, (name, value: unknown) =>
        name === 'reviewers' ? undefined : value,
      )
      expect(JSON.stringify(data)).not.toContain('@cilas.test')
      expect(text).not.toMatch(/"(email|account|user)":/)
      expect(text).not.toMatch(/account:/)
      expect(data.viewer.id).toMatch(/^person-\d+$/)
    }
  })
})

describe('the Payload Inbox source: assigned reviewers', () => {
  it('names each reviewer with their highest role', async () => {
    track(
      'thread-reviewers',
      await payload.create({
        collection: 'thread-reviewers',
        data: { user: other.id, article: articleId, assigned_at: new Date().toISOString() },
        overrideAccess: true,
      }),
    )
    const thread = (await load(admin)).threads[key('articles', articleId)]!
    expect(thread.reviewers).toMatchObject([{ account: other.id, role: 'member' }])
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

describe('the Payload Inbox source: what a decision and a send name', () => {
  const draft = async (label: string) =>
    trustedWrites(payload, track).create('articles', {
      title: uniq(label),
      slug: uniq(label),
      authors: [Number(owner.person)],
      tier: 'owner',
      review: { status: 'draft' },
    })

  const tokenOf = async (user: User) => {
    const made = await account(payload, track, 'admin', `source-decider-${user.id}`)
    const { token } = await payload.login({
      collection: 'users',
      data: { email: made.email, password: made.password },
      depth: 0,
    })
    return token!
  }

  it('gives the copy the review endpoint accepts, and shows the decision it wrote', async () => {
    const id = await draft('source-decide')
    await move('articles', id, owner, 'submitted')
    const waiting = (await load(admin)).threads[key('articles', id)]!
    expect(waiting.documentId).toBe(id)
    expect(waiting.decision.copy).toMatchObject({ request: 'changes' })

    const response = await rest('POST', `articles/${id}/review`, {
      token: await tokenOf(admin),
      headers: { Origin: siteOrigin() },
      json: {
        to: 'approved',
        note: null,
        tier: 'community',
        updatedAt: waiting.decision.copy!.updatedAt,
      },
    })
    expect(response.status).toBe(200)

    const data = await load(admin)
    const thread = data.threads[key('articles', id)]!
    expect(thread.events.at(-1)).toMatchObject({
      kind: 'status',
      status: 'published',
      tier: 'community',
    })
    expect(thread.decision.copy).toBeNull()
    expect(data.rows.find((row) => row.key === thread.key)).toMatchObject({ status: 'published' })
    const stored = await payload.db.findOne<{ id: number; thread_status?: string }>({
      collection: 'articles',
      where: { id: { equals: id } },
    })
    expect(stored?.thread_status).toBe('published')
  })

  it('gives an owner what they changed since the last send, and nothing after sending it', async () => {
    const id = await draft('source-draft')
    await move('articles', id, owner, 'submitted')
    const sent = (await load(owner)).threads[key('articles', id)]!
    expect(sent.ownerDraft).toEqual([])
    expect(sent.decision.canWithdraw).toBe(true)

    await payload.update({
      collection: 'articles',
      id,
      data: { title: 'A better title' } as never,
      locale: 'en',
      draft: true,
      user: owner,
      overrideAccess: false,
      depth: 0,
    })
    const edited = (await load(owner)).threads[key('articles', id)]!
    expect(edited.ownerDraft).toEqual([expect.objectContaining({ op: 'title' })])
    expect(edited.decision.copy!.updatedAt).not.toBe(sent.decision.copy!.updatedAt)
    expect((await load(admin)).threads[key('articles', id)]!.ownerDraft).toBeNull()

    expect(
      await ownerMove(payload, owner, { collection: 'articles', id }, { move: 'send' }),
    ).toEqual({ ok: true })
    const after = (await load(owner)).threads[key('articles', id)]!
    expect(after.ownerDraft).toEqual([])
    expect(after.events.filter((event) => event.kind === 'change')).toHaveLength(2)
  })

  it('offers no send for a publication, and no decision while nothing waits', async () => {
    const asOwner = await load(owner)
    const publication = asOwner.threads[key('publications', publicationId)]!
    expect(publication.ownerDraft).toBeNull()
    expect(publication.decision.canWithdraw).toBe(false)
    const returned = (await load(admin)).threads[key('articles', articleId)]!
    expect(returned.decision.copy).toBeNull()
  })
})

describe('the Payload Inbox source: updates and the nav count', () => {
  const note = async (recipient: User, link: string, description: string) =>
    track(
      'notifications',
      await payload.create({
        collection: 'notifications',
        data: { recipient: recipient.id, kind: 'comment', title: 'New comment', description, link },
        overrideAccess: true,
      }),
    )

  it('lists the viewer’s notifications that belong to no thread, with a localized link', async () => {
    const oldReview = documentLinks('articles', articleId).find((link) =>
      link.startsWith('/tower/review/'),
    )!
    const inThread = await note(admin, oldReview, 'A note of the thread')
    const apart = await note(admin, '/tower/articles', 'A note of its own')
    const data = await load(admin)
    const updates = data.rows.filter((row) => row.nature === 'update')
    expect(updates.map((row) => row.key)).toContain(`update:${apart.id}`)
    expect(updates.map((row) => row.key)).not.toContain(`update:${inThread.id}`)
    expect(updates.find((row) => row.key === `update:${apart.id}`)).toMatchObject({
      text: 'A note of its own',
      href: '/en/tower/articles',
      unread: true,
      kind: 'comment',
    })
  })

  it('keeps a review note of a document with no thread, with its actor and its Inbox link', async () => {
    const orphan = track(
      'notifications',
      await payload.create({
        collection: 'notifications',
        data: {
          recipient: other.id,
          kind: 'approved',
          title: 'Approved',
          description: 'No thread holds it',
          link: '/admin/collections/articles/999999',
          actor_name: 'Nadia',
        },
        overrideAccess: true,
      }),
    )
    const rows = (await load(other)).rows.filter((row) => row.nature === 'update')
    expect(rows.find((row) => row.key === `update:${orphan.id}`)).toMatchObject({
      actor: { name: 'Nadia' },
      href: '/en/tower/inbox?item=articles:999999',
    })
  })

  it('lights the nav dot for an unread update only, never for a note of a listed thread', async () => {
    await payload.delete({
      collection: 'notifications',
      where: { recipient: { equals: admin.id } },
      overrideAccess: true,
    })
    const ofThread = documentLinks('articles', articleId)[0]!
    await note(admin, ofThread, 'A note of the thread')
    expect((await inboxBadge(payload, admin)).updatesUnread).toBe(false)
    const before = (await inboxBadge(payload, admin)).count
    const apart = await note(admin, '/tower/calendar', 'A note of its own')
    expect(await inboxBadge(payload, admin)).toEqual({ count: before, updatesUnread: true })
    await payload.update({
      collection: 'notifications',
      id: apart.id,
      data: { read_at: new Date().toISOString() },
      overrideAccess: true,
    })
    expect((await inboxBadge(payload, admin)).updatesUnread).toBe(false)
  })

  it.each(['admin', 'owner', 'stranger'] as const)(
    'counts on the nav what the list counts for the %s',
    async (who) => {
      const user = { admin, owner, stranger: other }[who]
      const data = await load(user)
      expect(data.failed).toEqual([])
      expect(await inboxBadge(payload, user)).toEqual({
        count: badgeCount(data.rows),
        updatesUnread: data.rows.some((row) => row.nature === 'update' && row.unread),
      })
    },
  )
})

describe('the Payload Inbox source: the cards of owners and reviewers', () => {
  const CARD = ['bio', 'href', 'id', 'links', 'name', 'photo']

  it('reads each card in one pass, clipped, with the role and no private field', async () => {
    const reviewer = await login('fellow', 'source-card-reviewer')
    await payload.update({
      collection: 'people',
      id: Number(reviewer.person),
      data: { website: 'https://example.org/card', visible: false },
      overrideAccess: true,
    })
    track(
      'thread-reviewers',
      await payload.create({
        collection: 'thread-reviewers',
        data: { user: reviewer.id, article: articleId, assigned_at: new Date().toISOString() },
        overrideAccess: true,
      }),
    )
    const finds = vi.spyOn(payload, 'find')
    const data = await load(owner)
    const cardReads = finds.mock.calls.filter(
      ([args]) => args.collection === 'people' && args.depth === 1 && !args.select,
    )
    finds.mockRestore()
    expect(cardReads).toHaveLength(1)
    expect(cardReads[0]![0].where).toEqual({
      id: { in: expect.arrayContaining([Number(owner.person), Number(reviewer.person)]) },
    })

    const thread = data.threads[key('articles', articleId)]!
    expect(thread.owners).toMatchObject([{ role: 'member', person: { id: Number(owner.person) } }])
    const card = thread.reviewers.find(({ person }) => person?.id === Number(reviewer.person))!
    expect(card).toMatchObject({
      role: 'fellow',
      account: null,
      person: {
        links: [{ kind: 'website', url: 'https://example.org/card' }],
        href: null,
      },
    })
    for (const member of [...thread.owners, ...thread.reviewers]) {
      expect(Object.keys(member.person!).sort()).toEqual(CARD)
    }
    expect(JSON.stringify(data)).not.toContain('@cilas.test')
  })
})
