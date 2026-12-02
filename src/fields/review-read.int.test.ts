import { GRAPHQL_POST } from '@payloadcms/next/routes'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import type { User } from '@/payload-types'

import { createTracker } from '../../testing/payload.fixture'
import { rest } from '../../testing/payload-rest.test-utils'
import { trustedWrites, writePublishedArticle } from '../../testing/portal-lists.fixture'
import { account } from '../../testing/portal.fixture'
const { track, cleanup } = createTracker()
let payload: Payload
let admin: { user: User; token: string }
let owner: { user: User; token: string }
let other: { user: User; token: string }
let articleId: number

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

const NOTE = 'A note'

beforeAll(async () => {
  payload = await getPayload({ config })
  admin = await session('admin', 'review-read-admin')
  owner = await session('student', 'review-read-owner')
  other = await session('student', 'review-read-other')
  articleId = await writePublishedArticle(
    trustedWrites(payload, track).create,
    Number(owner.user.person),
    'Review read article',
  )
  const writes = trustedWrites(payload, track)
  await writes.edit('articles', articleId, { title: 'Review read article, edited' })
  await writes.submit('articles', articleId, 'changes')
  await writes.decide('articles', articleId, 'changes_requested')
})

afterAll(async () => {
  if (!payload) return
  await cleanup(payload)
  await payload.destroy()
})

const getDoc = async (token?: string) => {
  const response = await rest('GET', `articles/${articleId}?depth=0`, { token })
  return { status: response.status, body: (await response.json()) as Record<string, unknown> }
}

const graphql = async (query: string, token?: string) => {
  const post = GRAPHQL_POST(config)
  const response = await post(
    new Request('http://localhost:3000/api/graphql', {
      method: 'POST',
      body: JSON.stringify({ query }),
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `JWT ${token}` } : {}),
      },
    }),
  )
  return (await response.json()) as {
    data?: { Article?: { title?: string; review?: { status?: string | null } | null } | null }
    errors?: unknown[]
  }
}

const SELECTION = 'review { status request review_note }'

describe('who reads the review fields', () => {
  it('shows a signed-out reader a published document without them', async () => {
    const { status, body } = await getDoc()
    expect(status).toBe(200)
    expect(body.title).toBe('Review read article')
    expect(body.review).toBeUndefined()
  })

  it('shows a signed-in account that does not own the document none of them', async () => {
    const { body } = await getDoc(other.token)
    expect(body.title).toBe('Review read article')
    expect(body.review).toBeUndefined()
  })

  it('shows the owner and an admin the review group', async () => {
    for (const { token } of [owner, admin]) {
      const { body } = await getDoc(token)
      expect(body.review).toMatchObject({ status: 'approved' })
    }
  })

  it('gives a signed-out GraphQL read no review values', async () => {
    const found = await graphql(`{ Article(id: ${articleId}) { title ${SELECTION} } }`)
    expect(found.data?.Article?.title).toBe('Review read article')
    expect(JSON.stringify(found)).not.toContain(NOTE)
    expect(found.data?.Article?.review?.status ?? null).toBeNull()
  })

  it('gives the owner the values through GraphQL', async () => {
    const found = await graphql(`{ Article(id: ${articleId}) { ${SELECTION} } }`, owner.token)
    expect(found.data?.Article?.review?.status).toBe('approved')
  })

  it('gives a signed-out list read no review values', async () => {
    const response = await rest('GET', `articles?where[id][equals]=${articleId}&depth=0`)
    const { docs } = (await response.json()) as { docs: { review?: unknown }[] }
    expect(docs).toHaveLength(1)
    expect(docs[0].review).toBeUndefined()
  })

  it('does not let a signed-out reader filter on the review status', async () => {
    const response = await rest(
      'GET',
      `articles?where[review.status][equals]=changes_requested&depth=0`,
    )
    expect(response.status).toBe(400)
  })

  it('does not let a signed-out reader sort on the review status', async () => {
    const response = await rest('GET', `articles?sort=review.status&depth=0`)
    expect(response.status).toBe(400)
  })

  it('shows a signed-out versions read no review values', async () => {
    const response = await rest(
      'GET',
      `articles/versions?where[parent][equals]=${articleId}&depth=0`,
    )
    const text = await response.text()
    expect(text).not.toContain(NOTE)
    expect(text).not.toContain('changes_requested')
  })

  it('shows a signed-in non-owner no review values on the versions read', async () => {
    const response = await rest(
      'GET',
      `articles/versions?where[parent][equals]=${articleId}&depth=0`,
      { token: other.token },
    )
    const text = await response.text()
    expect(text).not.toContain(NOTE)
    expect(text).not.toContain('changes_requested')
  })

  it('shows the owner the review values on the versions read', async () => {
    const response = await rest(
      'GET',
      `articles/versions?where[parent][equals]=${articleId}&depth=0`,
      { token: owner.token },
    )
    const text = await response.text()
    expect(text).toContain(NOTE)
    expect(text).toContain('changes_requested')
  })
})

describe('who filters on the note', () => {
  const probes = [
    'where[review.review_note][like]=note',
    'where[review.review_note][exists]=true',
    'sort=review.review_note',
  ]

  it.each(probes)('refuses a non-owner with a person: %s', async (query) => {
    const response = await rest('GET', `articles?${query}&where[id][equals]=${articleId}&depth=0`, {
      token: other.token,
    })
    expect(response.status).toBe(400)
  })

  it.each(probes)(
    'refuses the owner too, who reads the values but filters on status only: %s',
    async (query) => {
      const response = await rest(
        'GET',
        `articles?${query}&where[id][equals]=${articleId}&depth=0`,
        { token: owner.token },
      )
      expect(response.status).toBe(400)
    },
  )

  it('refuses a signed-out reader', async () => {
    const response = await rest('GET', `articles?where[review.review_note][like]=note&depth=0`)
    expect(response.status).toBe(400)
  })

  it('lets an admin filter on the note', async () => {
    const response = await rest(
      'GET',
      `articles?where[review.review_note][like]=note&where[id][equals]=${articleId}&draft=true&depth=0`,
      { token: admin.token },
    )
    expect(response.status).toBe(200)
    const { docs } = (await response.json()) as { docs: unknown[] }
    expect(docs).toHaveLength(1)
  })

  it('still lets an account with a person filter on the status and the request, as owner lists do', async () => {
    const response = await rest(
      'GET',
      `articles?where[review.status][equals]=approved&where[review.request][exists]=false&where[id][equals]=${articleId}&depth=0`,
      { token: other.token },
    )
    expect(response.status).toBe(200)
  })
})

describe('what owners keep doing', () => {
  it('lets the owner filter on the review status', async () => {
    const response = await rest(
      'GET',
      `articles?where[review.status][equals]=approved&where[id][equals]=${articleId}&depth=0`,
      { token: owner.token },
    )
    expect(response.status).toBe(200)
    const { docs } = (await response.json()) as { docs: unknown[] }
    expect(docs).toHaveLength(1)
  })

  it('lets the owner edit the document under OWNER_EDITS', async () => {
    const response = await rest('PATCH', `articles/${articleId}?draft=true`, {
      token: owner.token,
      json: { title: 'Review read article, edited' },
    })
    expect(response.status).toBe(200)
  })

  it('lets the server read the fields with the Local API and overrideAccess', async () => {
    const doc = await payload.findByID({
      collection: 'articles',
      id: articleId,
      depth: 0,
      overrideAccess: true,
    })
    expect(doc.review?.status).toBeDefined()
  })

  it('lets an owner with a user, no overrideAccess, read their own review state', async () => {
    const doc = await payload.findByID({
      collection: 'articles',
      id: articleId,
      depth: 0,
      draft: true,
      user: owner.user,
      overrideAccess: false,
    })
    expect(doc.review).toMatchObject({ status: 'changes_requested', review_note: NOTE })
  })
})
