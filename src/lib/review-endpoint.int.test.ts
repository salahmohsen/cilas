import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import config from '@/payload.config'
import type { User } from '@/payload-types'

import { localServices } from '../../testing/local-services.test-utils'
import { mockNetwork } from '../../testing/msw-node.test-utils'
import { createTracker, uniq } from '../../testing/payload.fixture'
import { rest } from '../../testing/payload-rest.test-utils'
import { trustedWrites, writePublishedArticle } from '../../testing/portal-lists.fixture'
import { account } from '../../testing/portal.fixture'
import { resendInbox } from '../../testing/resend.test-utils'
import { holdRow, waitForLockWaiters } from '../../testing/row-lock.test-utils'
import { latestVersionOf } from './latest-version'
import { siteOrigin } from './origin'
import { ownerMove } from './owner-moves'
import type { ReviewedCollection } from './reviewed-fields'
import { REVIEW_EVENT_FIELD } from './reviewed-collections'

const inbox = resendInbox()
mockNetwork(inbox.handler, ...localServices)

const { track, cleanup } = createTracker()
let payload: Payload
let admin: User
let adminToken: string
let owner: User
let memberToken: string
let cycle: number
let slugs = 0

const session = async (role: Parameters<typeof account>[2], base: string) => {
  const made = await account(payload, track, role, base)
  const { token } = await payload.login({
    collection: 'users',
    data: { email: made.email, password: made.password },
  })
  if (!token) throw new Error(`No session for ${made.email}`)
  const user = await payload.findByID({ collection: 'users', id: made.id, depth: 0 })
  return { user, token }
}

beforeAll(async () => {
  payload = await getPayload({ config })
  ;({ user: admin, token: adminToken } = await session('admin', 'review-endpoint-admin'))
  ;({ user: owner } = await session('student', 'review-endpoint-owner'))
  ;({ token: memberToken } = await session('student', 'review-endpoint-member'))
  const place = track(
    'places',
    await payload.create({
      collection: 'places',
      data: { name: 'Review endpoint place', slug: uniq('endpoint-place'), city: uniq('Endtown') },
      overrideAccess: true,
    }),
  ).id
  cycle = track(
    'cycles',
    await payload.create({
      collection: 'cycles',
      data: { season: 'spring', start_year: 2037, place, start_date: '2037-03-04' },
      overrideAccess: true,
    }),
  ).id
})

afterAll(async () => {
  if (!payload) return
  await cleanup(payload)
  await payload.destroy()
})

const writes = () => trustedWrites(payload, track)

const draftArticle = (title: string, extra: Record<string, unknown> = {}) =>
  writes().create('articles', {
    title,
    slug: uniq(`endpoint-article-${++slugs}`),
    authors: [Number(owner.person)],
    tier: 'owner',
    review: { status: 'draft' },
    ...extra,
  })

const submitted = async (title: string, extra: Record<string, unknown> = {}) => {
  const id = await draftArticle(title, extra)
  await writes().submit('articles', id)
  return id
}

const live = (title: string) => writePublishedArticle(writes().create, Number(owner.person), title)

const liveWithSubmitted = async (title: string, request: 'changes' | 'removal') => {
  const id = await live(title)
  if (request === 'changes') await writes().edit('articles', id, { title: `${title}, edited` })
  await writes().submit('articles', id, request)
  return id
}

const currentCopy = async (collection: ReviewedCollection, id: number) => {
  const latest = await latestVersionOf(payload, collection, id, { overrideAccess: true })
  if (!latest) throw new Error(`No version of ${collection} ${id}`)
  return latest
}

type Sent = {
  token?: string
  origin?: string | null
  baseUrl?: string
  headers?: Record<string, string>
}

const send = (
  collection: string,
  id: number | string,
  json: unknown,
  { token = adminToken, origin = siteOrigin(), baseUrl, headers }: Sent = {},
) =>
  rest('POST', `${collection}/${id}/review`, {
    token,
    json,
    baseUrl,
    headers: { ...(origin === null ? {} : { Origin: origin }), ...headers },
  })

const bodyFor = async (
  collection: ReviewedCollection,
  id: number,
  to: string,
  extra: Record<string, unknown> = {},
) => ({ to, updatedAt: (await currentCopy(collection, id)).updatedAt, ...extra })

const answerOf = async (response: Response) => ({
  status: response.status,
  body: (await response.json()) as Record<string, unknown>,
})

const decideArticle = async (id: number, to: string, extra: Record<string, unknown> = {}) =>
  answerOf(await send('articles', id, await bodyFor('articles', id, to, extra)))

const OK = { status: 200, body: { ok: true } }
const STALE = { status: 409, body: { error: 'stale' } }

const publicRead = (id: number) =>
  payload
    .findByID({ collection: 'articles', id, depth: 0, overrideAccess: false })
    .catch((error: { status?: number }) => {
      if (error.status === 404 || error.status === 403) return null
      throw error
    })

const mainRow = (collection: ReviewedCollection, id: number) =>
  payload.findByID({ collection, id, draft: false, depth: 0, overrideAccess: true })

const reviewOf = async (id: number) => (await currentCopy('articles', id)).version.review

const eventsOf = async (collection: ReviewedCollection, id: number) => {
  const { docs } = await payload.find({
    collection: 'review-events',
    where: { [REVIEW_EVENT_FIELD[collection]]: { equals: id } },
    sort: ['at', 'id'],
    depth: 0,
    pagination: false,
    overrideAccess: true,
  })
  return docs.map((doc) => track('review-events', doc))
}

const adminDecisions = async (id: number) =>
  (await eventsOf('articles', id)).filter((event) => event.actor === admin.id)

const mailsTo = (user: User, title: string) =>
  inbox.to(user.email).filter((mail) => mail.html.includes(title))

const lockIsFree = async (id: number) => {
  const holder = await holdRow(payload, 'articles', id)
  await holder.release()
}

const raceOnRow = async <A, B>(id: number, first: () => Promise<A>, second: () => Promise<B>) => {
  const holder = await holdRow(payload, 'articles', id)
  let a: Promise<A> | undefined
  let b: Promise<B> | undefined
  try {
    a = first()
    await waitForLockWaiters(payload, holder.pid, 1)
    b = second()
    await waitForLockWaiters(payload, holder.pid, 2)
  } finally {
    await holder.release()
    await Promise.allSettled([a, b])
  }
  return [await a, await b] as const
}

describe('review-events: the review endpoint', () => {
  it('approve publishes a new article at the tier sent', async () => {
    const title = uniq('Endpoint approve new')
    const id = await submitted(title, { requested_tier: 'community' })
    expect(await publicRead(id)).toBeNull()

    expect(await decideArticle(id, 'approved', { tier: 'public' })).toEqual(OK)

    expect(await publicRead(id)).toMatchObject({ title, tier: 'public' })
  })

  it('approve a live edit publishes the copy', async () => {
    const title = uniq('Endpoint approve edit')
    const id = await liveWithSubmitted(title, 'changes')
    expect(await publicRead(id)).toMatchObject({ title })

    expect(await decideArticle(id, 'approved')).toEqual(OK)

    expect(await publicRead(id)).toMatchObject({ title: `${title}, edited`, _status: 'published' })
  })

  it('approving a course with cycle and tier publishes it at that tier', async () => {
    const { user: teacher } = await session('student', `endpoint-teacher-${++slugs}`)
    const id = await writes().create('courses', {
      title: uniq('Endpoint course'),
      slug: uniq('endpoint-course'),
      course_type: 'THEMATIC',
      tier: 'owner',
      fellows: [Number(teacher.person)],
      registration: { mode: 'closed' },
      review: { status: 'draft' },
    })
    await writes().submit('courses', id)

    expect(
      await answerOf(
        await send(
          'courses',
          id,
          await bodyFor('courses', id, 'approved', { tier: 'community', cycle }),
        ),
      ),
    ).toEqual(OK)

    expect(await mainRow('courses', id)).toMatchObject({
      _status: 'published',
      tier: 'community',
      cycle,
    })
    const after = await payload.findByID({ collection: 'users', id: teacher.id, depth: 0 })
    expect(teacher.roles).not.toContain('fellow')
    expect(after.roles).toContain('fellow')
  })

  it('a course approved at tier owner from /admin is public', async () => {
    const { user: teacher } = await session('fellow', `endpoint-admin-course-${++slugs}`)
    const id = await writes().create('courses', {
      title: uniq('Endpoint admin course'),
      slug: uniq('endpoint-admin-course'),
      course_type: 'THEMATIC',
      tier: 'owner',
      fellows: [Number(teacher.person)],
      registration: { mode: 'closed' },
      review: { status: 'draft' },
    })
    await writes().submit('courses', id)

    await payload.update({
      collection: 'courses',
      id,
      data: { review: { status: 'approved' }, cycle },
      user: admin,
      overrideAccess: false,
      depth: 0,
    })

    expect(await mainRow('courses', id)).toMatchObject({ _status: 'published', tier: 'public' })
  })

  it('approves a publication, with no tier in the write', async () => {
    const id = track(
      'publications',
      await payload.create({
        collection: 'publications',
        data: {
          title: uniq('Endpoint publication'),
          slug: uniq('endpoint-publication'),
          kind: 'research',
          editors: [Number(owner.person)],
          review: { status: 'submitted' },
        } as never,
        overrideAccess: true,
      }),
    ).id

    const body = await bodyFor('publications', id, 'approved', { tier: 'public' })
    const update = vi.spyOn(payload, 'update')
    expect(await answerOf(await send('publications', id, body))).toEqual(OK)

    const [written] = update.mock.calls.find(([args]) => args.collection === 'publications') ?? []
    update.mockRestore()
    expect(written?.data).toHaveProperty('review')
    expect(written?.data).not.toHaveProperty('tier')

    expect(await mainRow('publications', id)).toMatchObject({ _status: 'published' })
  })

  it('ask for changes stores the note; every move sets review_note, null when none', async () => {
    const id = await submitted(uniq('Endpoint notes'))

    expect(await decideArticle(id, 'changes_requested', { note: '  Shorten it.  ' })).toEqual(OK)
    expect(await reviewOf(id)).toMatchObject({
      status: 'changes_requested',
      review_note: 'Shorten it.',
    })
    expect((await adminDecisions(id)).at(-1)).toMatchObject({ note: 'Shorten it.' })

    await writes().submit('articles', id)
    await payload.update({
      collection: 'articles',
      id,
      data: { review: { review_note: 'Left over.' } },
      overrideAccess: true,
    })
    expect(await reviewOf(id)).toMatchObject({ status: 'submitted', review_note: 'Left over.' })

    expect(await decideArticle(id, 'approved')).toEqual(OK)
    expect((await reviewOf(id))?.review_note ?? null).toBeNull()
    expect((await adminDecisions(id)).at(-1)).toMatchObject({ to: 'approved', note: null })
  })

  it.each([
    ['changes', 'draft'],
    ['changes', 'submitted'],
    ['removal', 'approved'],
    ['removal', 'changes_requested'],
  ] as const)('%s → %s is outside the table: 400 with field to', async (asked, to) => {
    const id = await liveWithSubmitted(uniq(`Endpoint outside ${asked} ${to}`), asked)

    expect(await decideArticle(id, to, { note: 'A note' })).toMatchObject({
      status: 400,
      body: { field: 'to' },
    })
    expect(await reviewOf(id)).toMatchObject({ status: 'submitted' })
  })

  it.each([
    ['changes', 'changes_requested'],
    ['changes', 'rejected'],
    ['removal', 'rejected'],
  ] as const)('%s → %s without a note: 400 with field note', async (asked, to) => {
    const id = await liveWithSubmitted(uniq(`Endpoint no note ${asked} ${to}`), asked)

    expect(await decideArticle(id, to, { note: '  ' })).toMatchObject({
      status: 400,
      body: { field: 'note' },
    })
    expect(await reviewOf(id)).toMatchObject({ status: 'submitted' })
  })

  it('tier owner, an unknown cycle and a course approval with no cycle are each 400', async () => {
    const article = await submitted(uniq('Endpoint bad tier'))
    expect(await decideArticle(article, 'approved', { tier: 'owner' })).toMatchObject({
      status: 400,
      body: { field: 'tier' },
    })

    const { user: teacher } = await session('fellow', `endpoint-bad-cycle-${++slugs}`)
    const id = await writes().create('courses', {
      title: uniq('Endpoint bad cycle'),
      slug: uniq('endpoint-bad-cycle'),
      course_type: 'THEMATIC',
      tier: 'owner',
      fellows: [Number(teacher.person)],
      registration: { mode: 'closed' },
      review: { status: 'draft' },
    })
    await writes().submit('courses', id)
    for (const extra of [{}, { cycle: 2_000_000_000 }]) {
      expect(
        await answerOf(await send('courses', id, await bodyFor('courses', id, 'approved', extra))),
        JSON.stringify(extra),
      ).toMatchObject({ status: 400, body: { field: 'cycle' } })
    }
    expect(await mainRow('courses', id)).toMatchObject({ _status: 'draft' })
  })

  it('a course whose cycle has no registration is refused with the reason in the answer', async () => {
    const { user: teacher } = await session('fellow', `endpoint-no-registration-${++slugs}`)
    const id = await writes().create('courses', {
      title: uniq('Endpoint no registration'),
      slug: uniq('endpoint-no-registration'),
      course_type: 'THEMATIC',
      tier: 'owner',
      fellows: [Number(teacher.person)],
      review: { status: 'draft' },
    })
    await writes().submit('courses', id)

    expect(
      await answerOf(
        await send('courses', id, await bodyFor('courses', id, 'approved', { cycle })),
      ),
    ).toMatchObject({
      status: 400,
      body: {
        field: 'registration.mode',
        error: 'Set up registration on the cycle before publishing.',
      },
    })
    expect(await mainRow('courses', id)).toMatchObject({ _status: 'draft' })
  })

  it('an unfinished copy cannot be approved: 400 names the field', async () => {
    const id = await submitted(uniq('Endpoint unfinished'))
    await writes().edit('articles', id, { title: '' })

    expect(await decideArticle(id, 'approved')).toMatchObject({
      status: 400,
      body: { field: 'title' },
    })
    expect(await publicRead(id)).toBeNull()
    await lockIsFree(id)
  })

  describe('who may send a decision', () => {
    let id: number
    let body: Record<string, unknown>
    beforeAll(async () => {
      id = await submitted(uniq('Endpoint gate'))
      body = await bodyFor('articles', id, 'approved')
    })

    const WRONG_ORIGIN = { status: 403, body: { error: 'Wrong origin.' } }

    it('a member gets 403', async () => {
      expect(await answerOf(await send('articles', id, body, { token: memberToken }))).toEqual({
        status: 403,
        body: { error: 'Admins only.' },
      })
    })

    it('a foreign Origin gets 403', async () => {
      for (const origin of ['https://example.com', 'null', `${siteOrigin()}.example.com`]) {
        expect(await answerOf(await send('articles', id, body, { origin })), origin).toEqual(
          WRONG_ORIGIN,
        )
      }
    })

    it('a missing Origin gets 403', async () => {
      expect(await answerOf(await send('articles', id, body, { origin: null }))).toEqual(
        WRONG_ORIGIN,
      )
    })

    it('an unknown id gets 404', async () => {
      for (const unknown of [2_000_000_000, 'abc', '1.5']) {
        expect((await send('articles', unknown, body)).status, String(unknown)).toBe(404)
      }
    })

    it('a collection with no review has no endpoint', async () => {
      expect((await send('users', 1, body)).status).toBe(404)
    })

    it('a body that is not JSON gets 400', async () => {
      const response = await rest('POST', `articles/${id}/review`, {
        token: adminToken,
        headers: { Origin: siteOrigin(), 'Content-Type': 'application/json' },
      })
      expect(response.status).toBe(400)
    })

    it('a GET to the path is not served', async () => {
      const response = await rest('GET', `articles/${id}/review`, {
        token: adminToken,
        headers: { Origin: siteOrigin() },
      })
      expect(response.status).toBe(404)
    })

    it('left the submission as it was', async () => {
      expect(await reviewOf(id)).toMatchObject({ status: 'submitted' })
      expect(await adminDecisions(id)).toEqual([])
    })

    it('accepts the origin the request reached the server on', async () => {
      const baseUrl = 'http://cilas.example.test'
      expect(baseUrl).not.toBe(siteOrigin())
      expect(
        await answerOf(await send('articles', id, body, { baseUrl, origin: baseUrl })),
      ).toEqual(OK)
    })

    it('accepts the site origin on a request that reached another host', async () => {
      const other = await submitted(uniq('Endpoint site origin'))
      expect(
        await answerOf(
          await send('articles', other, await bodyFor('articles', other, 'approved'), {
            baseUrl: 'http://internal.example.test',
          }),
        ),
      ).toEqual(OK)
    })

    it('accepts the origin a proxy forwarded', async () => {
      const other = await submitted(uniq('Endpoint forwarded'))
      const headers = {
        'x-forwarded-proto': 'https',
        'x-forwarded-host': 'portal.example.test',
      }
      expect(
        await answerOf(
          await send('articles', other, await bodyFor('articles', other, 'approved'), {
            origin: 'https://portal.example.test',
            headers,
          }),
        ),
      ).toEqual(OK)
    })
  })

  it('the owner withdraws, then a commit with the old updatedAt gets 409 and nothing publishes', async () => {
    const id = await submitted(uniq('Endpoint withdrawn'))
    const body = await bodyFor('articles', id, 'approved')
    expect(
      await ownerMove(payload, owner, { collection: 'articles', id }, { move: 'withdraw' }),
    ).toEqual({ ok: true })

    expect(await answerOf(await send('articles', id, body))).toEqual(STALE)

    expect(await publicRead(id)).toBeNull()
    expect(await adminDecisions(id)).toEqual([])
    await lockIsFree(id)
  })

  it('a commit for a copy that was sent again gets 409', async () => {
    const id = await submitted(uniq('Endpoint resubmitted'))
    const body = await bodyFor('articles', id, 'approved')
    const target = { collection: 'articles', id } as const
    await ownerMove(payload, owner, target, { move: 'withdraw' })
    await writes().submit('articles', id)

    expect(await answerOf(await send('articles', id, body))).toEqual(STALE)
    expect(await publicRead(id)).toBeNull()
  })

  it('an updatedAt later than the current copy gets 409 and nothing publishes', async () => {
    const id = await submitted(uniq('Endpoint future'))
    const { updatedAt } = await currentCopy('articles', id)

    for (const later of [
      new Date(Date.parse(updatedAt) + 1).toISOString(),
      '2099-01-01T00:00:00Z',
    ]) {
      expect(
        await answerOf(await send('articles', id, { to: 'approved', updatedAt: later })),
        later,
      ).toEqual(STALE)
    }

    expect(await publicRead(id)).toBeNull()
    expect(await adminDecisions(id)).toEqual([])
  })

  it('the current updatedAt in another ISO form is accepted', async () => {
    const id = await submitted(uniq('Endpoint ISO offset'))
    const { updatedAt } = await currentCopy('articles', id)
    const shifted = new Date(Date.parse(updatedAt) + 2 * 3_600_000)
      .toISOString()
      .replace('Z', '+02:00')

    expect(
      await answerOf(await send('articles', id, { to: 'approved', updatedAt: shifted })),
    ).toEqual(OK)
  })

  it('the same commit sent twice returns 200 both times and sends one email', async () => {
    const title = uniq('Endpoint twice')
    const id = await submitted(title)
    const body = await bodyFor('articles', id, 'changes_requested', { note: 'Once.' })
    inbox.sent = []

    expect(await answerOf(await send('articles', id, body))).toEqual(OK)
    expect(await answerOf(await send('articles', id, body))).toEqual({
      status: 200,
      body: { ok: true, repeated: true },
    })

    expect(mailsTo(owner, title)).toHaveLength(1)
    expect(await adminDecisions(id)).toHaveLength(1)
    await lockIsFree(id)
  })

  it('two commits with different verdicts at once: one writes, the other gets 409', async () => {
    const title = uniq('Endpoint two verdicts')
    const id = await submitted(title)
    const approve = await bodyFor('articles', id, 'approved')
    const ask = { ...approve, to: 'changes_requested', note: 'Not yet.' }
    inbox.sent = []

    const [first, second] = await raceOnRow(
      id,
      () => send('articles', id, approve),
      () => send('articles', id, ask),
    )

    expect(await answerOf(first)).toEqual(OK)
    expect(await answerOf(second)).toEqual(STALE)
    expect(await adminDecisions(id)).toMatchObject([{ to: 'approved' }])
    expect(mailsTo(owner, title)).toHaveLength(1)
  })

  it('admin first, then the owner withdraws at once: the withdraw is refused as decided', async () => {
    const title = uniq('Endpoint admin first')
    const id = await submitted(title)
    const approve = await bodyFor('articles', id, 'approved')
    inbox.sent = []

    const [decision, withdraw] = await raceOnRow(
      id,
      () => send('articles', id, approve),
      () => ownerMove(payload, owner, { collection: 'articles', id }, { move: 'withdraw' }),
    )

    expect(await answerOf(decision)).toEqual(OK)
    expect(withdraw).toEqual({ ok: false, reason: 'decided' })
    expect(await mainRow('articles', id)).toMatchObject({ title, _status: 'published' })
    expect(mailsTo(owner, title)).toHaveLength(1)
  })

  it('owner first, then the admin approves at once: the admin gets 409', async () => {
    const title = uniq('Endpoint owner first')
    const id = await submitted(title)
    const approve = await bodyFor('articles', id, 'approved')
    inbox.sent = []

    const [withdraw, decision] = await raceOnRow(
      id,
      () => ownerMove(payload, owner, { collection: 'articles', id }, { move: 'withdraw' }),
      () => send('articles', id, approve),
    )

    expect(withdraw).toEqual({ ok: true })
    expect(await answerOf(decision)).toEqual(STALE)
    expect(await publicRead(id)).toBeNull()
    expect(await adminDecisions(id)).toEqual([])
    expect(mailsTo(owner, title)).toEqual([])
  })

  it('a removal approved takes the article off the site; keeping it needs a note', async () => {
    const removed = await liveWithSubmitted(uniq('Endpoint removal'), 'removal')
    expect(await decideArticle(removed, 'draft')).toEqual(OK)
    expect(await publicRead(removed)).toBeNull()
    expect(await reviewOf(removed)).toMatchObject({ status: 'draft' })

    const title = uniq('Endpoint kept')
    const kept = await liveWithSubmitted(title, 'removal')
    expect(await decideArticle(kept, 'rejected')).toMatchObject({
      status: 400,
      body: { field: 'note' },
    })
    expect(await decideArticle(kept, 'rejected', { note: 'It stays.' })).toEqual(OK)
    expect(await publicRead(kept)).toMatchObject({ title, _status: 'published' })
    expect(await reviewOf(kept)).toMatchObject({ status: 'rejected', review_note: 'It stays.' })
  })

  it('a 400 releases the row lock', async () => {
    const id = await submitted(uniq('Endpoint lock after 400'))
    expect((await decideArticle(id, 'rejected')).status).toBe(400)
    await lockIsFree(id)
  })
})
