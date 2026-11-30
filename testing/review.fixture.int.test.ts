import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { statusOf, statusInputOf, type ReviewedDoc } from '@/lib/review-status'
import config from '@/payload.config'

import { localServices } from './local-services.test-utils'
import { mockNetwork } from './msw-node.test-utils'
import { resendInbox } from './resend.test-utils'
import { reviewWorld, type ReviewWorld } from './review.fixture'

mockNetwork(resendInbox().handler, ...localServices)

let payload: Payload
let world: ReviewWorld
let cleaned = false

beforeAll(async () => {
  payload = await getPayload({ config })
  world = await reviewWorld(payload)
}, 300_000)

afterAll(async () => {
  if (!payload) return
  try {
    if (world && !cleaned) await world.cleanup()
  } finally {
    await payload.destroy()
  }
})

const keyOf = async (collection: 'articles' | 'courses', id: number) => {
  const main = (await payload.findByID({
    collection,
    id,
    draft: false,
    depth: 0,
    locale: 'all',
    overrideAccess: true,
  })) as unknown as ReviewedDoc
  const { docs } = await payload.findVersions({
    collection,
    where: { parent: { equals: id }, latest: { equals: true } },
    sort: ['-updatedAt', '-id'],
    limit: 1,
    depth: 0,
    locale: 'all',
    overrideAccess: true,
  })
  const latest = { ...docs[0]!.version, id } as unknown as ReviewedDoc
  return statusOf(statusInputOf({ collection, main, latest, read: 'full' }))
}

describe('reviewWorld', () => {
  it('builds each document at the state its name says', async () => {
    const { articles, course } = world
    expect(await keyOf('courses', course.id)).toBe('submitted')
    expect(await keyOf('articles', articles.submitted.id)).toBe('submitted')
    expect(await keyOf('articles', articles.unsentEdits.id)).toBe('published_unsent')
    expect(await keyOf('articles', articles.editsInReview.id)).toBe('published_edits')
    expect(await keyOf('articles', articles.removalRequest.id)).toBe('published_removal')
    const publication = await payload.findByID({
      collection: 'publications',
      id: world.publication.id,
      depth: 0,
      overrideAccess: true,
    })
    expect(publication.review?.status).toBe('submitted')
  })

  it('gives each document the updatedAt of its latest version', async () => {
    const { docs } = await payload.findVersions({
      collection: 'courses',
      where: { parent: { equals: world.course.id }, latest: { equals: true } },
      sort: ['-updatedAt', '-id'],
      limit: 1,
      depth: 0,
      overrideAccess: true,
    })
    expect(docs[0]?.updatedAt).toBe(world.course.updatedAt)
  })

  it('cleans up after itself', async () => {
    await world.cleanup()
    cleaned = true
    const { totalDocs } = await payload.count({
      collection: 'courses',
      where: { id: { equals: world.course.id } },
      overrideAccess: true,
    })
    expect(totalDocs).toBe(0)
  })
})
