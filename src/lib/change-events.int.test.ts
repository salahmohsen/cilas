import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import type { User } from '@/payload-types'

import { localServices } from '../../testing/local-services.test-utils'
import { mockNetwork } from '../../testing/msw-node.test-utils'
import { createTracker, uniq } from '../../testing/payload.fixture'
import { trustedWrites } from '../../testing/portal-lists.fixture'
import { account } from '../../testing/portal.fixture'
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

const login = async (key: 'admin' | 'student', name: string) => {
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
