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
import { OWNER_FIELD, REVIEWED } from './reviewed-collections'

const inbox = resendInbox()
mockNetwork(inbox.handler, ...localServices)

const { track, cleanup } = createTracker()
let payload: Payload
let adminToken: string
let owner: User
let ownerToken: string
let strangerToken: string
let submittedId: number
let draftId: number
let liveId: number
let courseId: number
let sessionId: number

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
  ;({ token: adminToken } = await session('admin', 'filter-admin'))
  ;({ user: owner, token: ownerToken } = await session('student', 'filter-owner'))
  ;({ token: strangerToken } = await session('student', 'filter-stranger'))
  const writes = trustedWrites(payload, track)
  const make = (label: string, review: Record<string, unknown>) =>
    writes.create('articles', {
      title: uniq(label),
      slug: uniq(label),
      authors: [Number(owner.person)],
      tier: 'owner',
      review,
    })
  submittedId = await make('filter-submitted', { status: 'submitted' })
  draftId = await make('filter-draft', { status: 'draft' })
  liveId = await writePublishedArticle(writes.create, Number(owner.person), uniq('filter-live'))
  const place = track(
    'places',
    await payload.create({
      collection: 'places',
      data: { name: 'Filter place', slug: uniq('filter-place'), city: uniq('Filtertown') },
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
  courseId = await writes.create('courses', {
    title: uniq('filter-course'),
    slug: uniq('filter-course'),
    fellows: [Number(owner.person)],
    course_type: 'THEMATIC',
    cycle,
    registration: { mode: 'closed' },
    tier: 'public',
    _status: 'published',
    review: { status: 'approved' },
  })
  sessionId = track(
    'sessions',
    await payload.create({
      collection: 'sessions',
      data: { course: courseId, title: 'Filter session' } as never,
      overrideAccess: true,
    }),
  ).id
})

afterAll(async () => {
  if (!payload) return
  await cleanup(payload)
  await payload.destroy()
})

const find = async (token: string, query: string) => {
  const response = await rest('GET', `articles?depth=0&limit=100&${query}`, { token })
  return {
    status: response.status,
    ids: (((await response.json()) as { docs?: { id: number }[] }).docs ?? []).map(({ id }) => id),
  }
}

const count = async (token: string, query: string) => {
  const response = await rest('GET', `articles/count?${query}`, { token })
  return {
    status: response.status,
    total: ((await response.json()) as { totalDocs?: number }).totalDocs,
  }
}

const STATUSES = ['draft', 'submitted', 'changes_requested', 'approved', 'rejected']
const REQUESTS = ['changes', 'removal']
const on = (path: string, value: string) => `where[${path}][equals]=${value}`
const withinOwnArticles = (query = '') =>
  [`where[id][in]=${[submittedId, draftId, liveId].join(',')}`, query].filter(Boolean).join('&')

describe('only admins and the owners of a document filter on its review state', () => {
  it('a person-linked non-owner reads the same result for every value of review.status and review.request', async () => {
    expect((await find(strangerToken, withinOwnArticles())).ids).toContain(liveId)
    const results = new Set<string>()
    for (const [path, values] of [
      ['review.status', STATUSES],
      ['review.request', REQUESTS],
    ] as const) {
      for (const value of values) {
        const found = await find(strangerToken, on(path, value))
        results.add(JSON.stringify(found))
        const counted = await count(strangerToken, on(path, value))
        results.add(JSON.stringify(counted))
      }
    }
    expect([...results].sort()).toEqual(
      [JSON.stringify({ status: 200, ids: [] }), JSON.stringify({ status: 200, total: 0 })].sort(),
    )
  })

  it('also through or / and groups, sort and not_equals', async () => {
    for (const query of [
      'where[or][0][review.status][equals]=draft&where[or][1][title][exists]=true',
      'where[and][0][review.status][not_equals]=draft',
      'where[review.status][in]=draft,submitted',
      'where[review.status][exists]=true',
      'sort=review.status',
      'sort=-review.request',
    ]) {
      expect(await find(strangerToken, query), query).toEqual({ status: 200, ids: [] })
    }
  })

  it('also when the filter comes in a POST body (method override) or through a relationship', async () => {
    const override = async (value: string) => {
      const response = await rest('POST', 'articles', {
        token: strangerToken,
        body: new URLSearchParams({
          depth: '0',
          [`where[review.status][equals]`]: value,
        }) as unknown as FormData,
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'X-Payload-HTTP-Method-Override': 'GET',
        },
      })
      const { docs } = (await response.json()) as { docs?: { id: number }[] }
      return { status: response.status, ids: (docs ?? []).map(({ id }) => id) }
    }
    for (const value of STATUSES) {
      expect(await override(value), value).toEqual({ status: 200, ids: [] })
    }

    const sessionsOf = async (token: string, value: string) => {
      const response = await rest(
        'GET',
        `sessions?depth=0&where[course][equals]=${courseId}&${on('course.review.status', value)}`,
        { token },
      )
      const { docs } = (await response.json()) as { docs?: { id: number }[] }
      return { status: response.status, ids: (docs ?? []).map(({ id }) => id) }
    }
    const answers = new Set<string>()
    for (const value of STATUSES) {
      answers.add(JSON.stringify(await sessionsOf(strangerToken, value)))
    }
    expect([...answers]).toEqual([JSON.stringify({ status: 200, ids: [] })])
    expect((await sessionsOf(adminToken, 'approved')).ids).toContain(sessionId)
  })

  it('the owner and an admin still filter on both paths', async () => {
    for (const token of [ownerToken, adminToken]) {
      const submitted = await find(token, withinOwnArticles(on('review.status', 'submitted')))
      expect(submitted.status).toBe(200)
      expect(submitted.ids).toContain(submittedId)
      expect(submitted.ids).not.toContain(draftId)
      const draft = await find(token, withinOwnArticles(on('review.status', 'draft')))
      expect(draft.ids).toContain(draftId)
      expect(draft.ids).not.toContain(submittedId)
      expect((await find(token, withinOwnArticles('sort=review.status'))).ids).toEqual(
        expect.arrayContaining([submittedId, draftId]),
      )
      expect((await find(token, on('review.request', 'removal'))).status).toBe(200)
      expect((await count(token, on('review.status', 'submitted'))).total).toBeGreaterThanOrEqual(1)
    }
    expect((await find(ownerToken, on('review.status', 'approved'))).ids).not.toContain(999_999_999)
  })

  it('a request that names no review path is unchanged for the stranger', async () => {
    const plain = await find(strangerToken, withinOwnArticles('where[title][exists]=true'))
    expect(plain.ids).toContain(liveId)
  })

  it("names each collection's owner field once: OWNER_FIELD", () => {
    expect(REVIEWED.map(({ collection, owners }) => OWNER_FIELD[collection] === owners)).toEqual([
      true,
      true,
      true,
    ])
    expect(OWNER_FIELD).toEqual({
      articles: 'authors',
      courses: 'fellows',
      publications: 'editors',
    })
  })
})
