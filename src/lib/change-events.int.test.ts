import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import type { User } from '@/payload-types'

import { localServices } from '../../testing/local-services.test-utils'
import { mockNetwork } from '../../testing/msw-node.test-utils'
import { createTracker, uniq } from '../../testing/payload.fixture'
import { trustedWrites } from '../../testing/portal-lists.fixture'
import { account } from '../../testing/portal.fixture'
import { richText } from '../../testing/rich-text.fixture'
import { resendInbox } from '../../testing/resend.test-utils'
import type { ChangePart } from './thread-parts'
import { DASHBOARD_EDIT_WINDOW_MS } from './thread-write'

const inbox = resendInbox()
mockNetwork(inbox.handler, ...localServices)

const { track, cleanup } = createTracker()
let payload: Payload
let admin: User
let owner: User
let other: User

const login = async (key: 'admin' | 'fellow' | 'student', name: string) => {
  const made = await account(payload, track, key, name)
  const { user } = await payload.login({
    collection: 'users',
    data: { email: made.email, password: made.password },
    depth: 0,
  })
  return user!
}

beforeAll(async () => {
  payload = await getPayload({ config })
  admin = await login('admin', 'change-admin')
  owner = await login('student', 'change-owner')
  other = await login('student', 'change-other')
})

afterAll(async () => {
  if (!payload) return
  await cleanup(payload)
  await payload.destroy()
})

const lexical = (...paragraphs: string[]) => ({
  root: {
    type: 'root',
    format: '',
    indent: 0,
    version: 1,
    direction: 'ltr',
    children: paragraphs.map((text) => ({
      type: 'paragraph',
      format: '',
      indent: 0,
      version: 1,
      direction: 'ltr',
      children: [
        { type: 'text', text, format: 0, detail: 0, mode: 'normal', style: '', version: 1 },
      ],
    })),
  },
})

const newArticle = (label: string) =>
  trustedWrites(payload, track).create('articles', {
    title: uniq(label),
    slug: uniq(label),
    authors: [Number(owner.person)],
    tier: 'owner',
    review: { status: 'draft' },
  })

const save = (
  id: number,
  user: User,
  data: Record<string, unknown>,
  options: { draft?: boolean; autosave?: boolean } = {},
) =>
  payload.update({
    collection: 'articles',
    id,
    data: data as never,
    locale: 'en',
    user,
    overrideAccess: false,
    depth: 0,
    ...options,
  })

const send = (id: number, data: Record<string, unknown> = {}) =>
  save(id, owner, { ...data, review: { status: 'submitted' } })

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

const changesOf = async (id: number, source: string) =>
  (await threadOf(id)).filter((event) => event.kind === 'change' && event.source === source)

const partsOf = (event: { parts?: unknown } | undefined) => (event?.parts ?? []) as ChangePart[]
const ops = (parts: ChangePart[]) => parts.map((part) => part.op)

describe('owner send of a course: its sessions and its reading list', () => {
  it('a resend names the sessions and the readings added, renamed and removed since the last send', async () => {
    const fellow = await login('fellow', 'change-fellow')
    const writes = trustedWrites(payload, track)
    const place = track(
      'places',
      await payload.create({
        collection: 'places',
        data: { name: 'Change place', slug: uniq('change-place'), city: uniq('Changeville') },
        overrideAccess: true,
      }),
    ).id
    const cycle = track(
      'cycles',
      await payload.create({
        collection: 'cycles',
        data: { season: 'spring', start_year: 2038, place, start_date: '2038-03-04' },
        overrideAccess: true,
      }),
    ).id
    const id = await writes.create('courses', {
      title: uniq('Change course'),
      slug: uniq('change-course'),
      course_type: 'THEMATIC',
      description: richText('What we read.'),
      tier: 'owner',
      cycle,
      registration: { mode: 'closed' },
      fellows: [Number(fellow.person)],
      bibliography: [
        { type: 'reading', title: 'Arendt' },
        { type: 'reading', title: 'Said' },
      ],
      review: { status: 'draft' },
    })
    const session = async (title: string, position: number) =>
      track(
        'sessions',
        await payload.create({
          collection: 'sessions',
          data: { course: id, title, position } as never,
          locale: 'en',
          user: fellow,
          overrideAccess: false,
        }),
      ).id
    const kept = await session('Opening', 1)
    const renamed = await session('Archives', 2)
    const gone = await session('Field trip', 3)
    const sendCourse = (data: Record<string, unknown> = {}) =>
      payload.update({
        collection: 'courses',
        id,
        data: { ...data, review: { status: 'submitted' } } as never,
        locale: 'en',
        user: fellow,
        overrideAccess: false,
        depth: 0,
      })
    await sendCourse()
    await payload.update({
      collection: 'courses',
      id,
      data: { review: { status: 'changes_requested', review_note: 'More readings.' } } as never,
      user: admin,
      overrideAccess: false,
      depth: 0,
    })
    const stored = (await payload.findByID({
      collection: 'courses',
      id,
      draft: true,
      depth: 0,
      overrideAccess: true,
    })) as unknown as { bibliography: { id: string; title: string }[] }
    await payload.update({
      collection: 'sessions',
      id: renamed,
      data: { title: 'Archives and memory' },
      locale: 'en',
      user: fellow,
      overrideAccess: false,
    })
    await payload.delete({ collection: 'sessions', id: gone, overrideAccess: true })
    await session('Closing', 4)
    await sendCourse({
      bibliography: [
        { id: stored.bibliography[0]!.id, type: 'reading', title: 'Arendt, 1958' },
        { type: 'reading', title: 'Fanon' },
      ],
    })

    const { docs } = await payload.find({
      collection: 'thread-events',
      where: { and: [{ course: { equals: id } }, { source: { equals: 'owner-send' } }] },
      sort: ['at', 'id'],
      depth: 0,
      pagination: false,
      overrideAccess: true,
    })
    expect(docs).toHaveLength(2)
    const parts = partsOf(docs[1])
    expect(parts.find((part) => part.op === 'reading')).toEqual({
      op: 'reading',
      lang: 'en',
      items: [
        { change: 'renamed', title: 'Arendt, 1958', was: 'Arendt' },
        { change: 'added', title: 'Fanon' },
        { change: 'removed', title: 'Said' },
      ],
    })
    expect(parts.find((part) => part.op === 'sessions')).toEqual({
      op: 'sessions',
      lang: 'en',
      items: [
        { change: 'kept', title: 'Opening' },
        { change: 'renamed', title: 'Archives and memory', was: 'Archives' },
        { change: 'added', title: 'Closing' },
      ],
    })
    expect(kept).toBeGreaterThan(0)

    const resend = async (change: (rows: object[]) => object[]) => {
      await payload.update({
        collection: 'courses',
        id,
        data: { review: { status: 'changes_requested', review_note: 'Again.' } } as never,
        user: admin,
        overrideAccess: false,
        depth: 0,
      })
      const { bibliography, title } = (await payload.findByID({
        collection: 'courses',
        id,
        draft: true,
        depth: 0,
        locale: 'en',
        overrideAccess: true,
      })) as unknown as { bibliography: object[]; title: string }
      await sendCourse({ title: `${title}.`, bibliography: change(bibliography) })
      const sent = (
        await payload.find({
          collection: 'thread-events',
          where: { and: [{ course: { equals: id } }, { source: { equals: 'owner-send' } }] },
          sort: ['-at', '-id'],
          limit: 1,
          depth: 0,
          overrideAccess: true,
        })
      ).docs[0]
      return partsOf(sent).find((part) => part.op === 'reading')
    }
    const changesOfItems = (part: ChangePart | undefined) =>
      part?.op === 'reading' ? part.items.map(({ change }) => change) : part

    await resend(([first, second]) => [
      { ...first, href: 'https://example.org/a', note: 'ch. 2' },
      second!,
    ])
    expect(await resend((rows) => rows)).toBeUndefined()
    expect(
      changesOfItems(
        await resend(([first, second]) => [{ ...first, href: 'https://example.org/b' }, second!]),
      ),
    ).toEqual(['edited', 'kept'])
    expect(changesOfItems(await resend((rows) => rows.toReversed()))).toEqual([
      'reordered',
      'reordered',
    ])
  })
})

describe('owner send: the change event carries its parts', () => {
  it('a first send has a submission part; a resend has the text, title, details and people it changed', async () => {
    const id = await newArticle('change-send')
    await send(id, {
      title: 'First title',
      body: lexical('One', 'Two'),
      requested_tier: 'community',
    })
    const [first] = await changesOf(id, 'owner-send')
    expect(partsOf(first)).toEqual([
      {
        op: 'submission',
        excerpt: 'One\nTwo',
        lang: 'en',
        words: 2,
        requestedTier: 'community',
      },
    ])

    await save(id, admin, { review: { status: 'changes_requested', review_note: 'Revise.' } })
    await send(id, {
      title: 'Second title',
      body: lexical('One', 'Two, changed', 'Three'),
      requested_tier: 'public',
      authors: [Number(owner.person), Number(other.person)],
    })
    const sends = await changesOf(id, 'owner-send')
    expect(sends).toHaveLength(2)
    const parts = partsOf(sends[1])
    expect(parts.filter((part) => part.op !== 'people' && part.op !== 'text')).toEqual([
      { op: 'title', lang: 'en', from: 'First title', to: 'Second title' },
      { op: 'details', rows: [{ field: 'requestedTier', from: 'community', to: 'public' }] },
    ])
    const text = parts.filter((part) => part.op === 'text')
    expect(text.map((part) => [part.paragraph, 'added' in part && part.added === true])).toEqual([
      [2, false],
      [3, true],
    ])
    expect(JSON.stringify(text[0])).toContain('changed')
    const [people] = parts.filter((part) => part.op === 'people')
    expect(people).toMatchObject({ role: 'authors', removed: [], kept: expect.any(Array) })
    expect(people && 'added' in people ? people.added : []).toHaveLength(1)
  })

  it('an owner draft save and an autosave write no event', async () => {
    const id = await newArticle('change-owner-draft')
    await send(id, { title: 'Sent', body: lexical('One') })
    await save(id, admin, { review: { status: 'changes_requested', review_note: 'Revise.' } })
    const before = (await threadOf(id)).length
    await save(id, owner, { title: 'Draft edit' }, { draft: true })
    await save(id, owner, { title: 'Autosaved edit' }, { draft: true, autosave: true })
    expect(await threadOf(id)).toHaveLength(before)
  })
})

describe('admin dashboard save: one dashboard-edit event, merged for ten minutes', () => {
  it("writes one event on an open thread and updates it with the same admin's next save", async () => {
    const id = await newArticle('change-dashboard')
    await send(id, { title: 'Owner title', body: lexical('One', 'Two') })
    await save(id, admin, { title: 'Admin title' }, { draft: true })
    let edits = await changesOf(id, 'dashboard-edit')
    expect(edits).toHaveLength(1)
    expect(edits[0]).toMatchObject({ side: 'admin', actor: admin.id })
    expect(partsOf(edits[0])).toEqual([
      { op: 'title', lang: 'en', from: 'Owner title', to: 'Admin title' },
    ])

    await save(
      id,
      admin,
      { title: 'Admin title 2', body: lexical('One', 'Two edited') },
      { draft: true },
    )
    edits = await changesOf(id, 'dashboard-edit')
    expect(edits).toHaveLength(1)
    expect(ops(partsOf(edits[0]))).toEqual(['title', 'text'])
    expect(partsOf(edits[0])[0]).toEqual({
      op: 'title',
      lang: 'en',
      from: 'Owner title',
      to: 'Admin title 2',
    })
    expect((await threadOf(id)).map(({ kind }) => kind)).toEqual(['change', 'change'])
  })

  it("compares an admin's first manual save with the copy before their autosave", async () => {
    const id = await newArticle('change-after-autosave')
    await send(id, { title: 'Owner title' })
    await save(id, admin, { title: 'Admin title' }, { draft: true, autosave: true })
    await save(id, admin, { title: 'Admin title' }, { draft: true })
    const edits = await changesOf(id, 'dashboard-edit')
    expect(edits).toHaveLength(1)
    expect(partsOf(edits[0])).toEqual([
      { op: 'title', lang: 'en', from: 'Owner title', to: 'Admin title' },
    ])
  })

  it('writes a new event after ten minutes, and for another admin', async () => {
    const id = await newArticle('change-window')
    await send(id, { title: 'Owner title' })
    await save(id, admin, { title: 'One' }, { draft: true })
    const [first] = await changesOf(id, 'dashboard-edit')
    await payload.update({
      collection: 'thread-events',
      id: first!.id,
      data: { at: new Date(Date.now() - DASHBOARD_EDIT_WINDOW_MS - 60_000).toISOString() },
      overrideAccess: true,
    })
    await save(id, admin, { title: 'Two' }, { draft: true })
    const edits = await changesOf(id, 'dashboard-edit')
    expect(edits).toHaveLength(2)
    expect(partsOf(edits[1])).toEqual([{ op: 'title', lang: 'en', from: 'One', to: 'Two' }])

    const second = await login('admin', 'change-admin-2')
    await save(id, second, { title: 'Three' }, { draft: true })
    expect(await changesOf(id, 'dashboard-edit')).toHaveLength(3)
  })

  it('writes none for an autosave, for a closed thread or for a document with no thread', async () => {
    const none = await newArticle('change-no-thread')
    await save(none, admin, { title: 'Edited' }, { draft: true })
    expect(await threadOf(none)).toHaveLength(0)

    const id = await newArticle('change-autosave')
    await send(id, { title: 'Owner title' })
    await save(id, admin, { title: 'Autosaved' }, { draft: true, autosave: true })
    expect(await changesOf(id, 'dashboard-edit')).toHaveLength(0)

    await save(id, admin, { review: { status: 'rejected', review_note: 'No.' } })
    const events = (await threadOf(id)).length
    await save(id, admin, { title: 'After the decision' }, { draft: true })
    expect(await threadOf(id)).toHaveLength(events)
  })

  it('keeps review-events as it was: only moves write a row', async () => {
    const id = await newArticle('change-review-rows')
    await send(id, { title: 'Owner title' })
    await save(id, admin, { title: 'Admin title' }, { draft: true })
    await save(id, admin, { review: { status: 'changes_requested', review_note: 'Revise.' } })
    const { docs } = await payload.find({
      collection: 'review-events',
      where: { article: { equals: id } },
      sort: ['at', 'id'],
      depth: 0,
      pagination: false,
      overrideAccess: true,
    })
    expect(docs.map(({ from, to }) => `${from}>${to}`)).toEqual([
      'draft>submitted',
      'submitted>changes_requested',
    ])
    expect((await threadOf(id)).map(({ kind, source }) => source ?? kind)).toEqual([
      'owner-send',
      'dashboard-edit',
      'message',
    ])
  })
})
