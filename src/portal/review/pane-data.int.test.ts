import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { getReviewQueue } from '@/lib/review-queue'
import config from '@/payload.config'
import type { User } from '@/payload-types'

import { localServices } from '../../../testing/local-services.test-utils'
import { mockNetwork } from '../../../testing/msw-node.test-utils'
import { createTracker, uniq } from '../../../testing/payload.fixture'
import { trustedWrites } from '../../../testing/portal-lists.fixture'
import { account } from '../../../testing/portal.fixture'
import { resendInbox } from '../../../testing/resend.test-utils'
import { reviewWorld, type ReviewWorld } from '../../../testing/review.fixture'
import { reviewPane } from './pane-data'
import { reviewRows } from './review-rows'

mockNetwork(resendInbox().handler, ...localServices)

const { track, cleanup } = createTracker()
let payload: Payload
let world: ReviewWorld
let admin: User
let student: User
let fellow: User

const userOf = async (id: number) =>
  payload.findByID({ collection: 'users', id, depth: 0, overrideAccess: true })

beforeAll(async () => {
  payload = await getPayload({ config })
  world = await reviewWorld(payload)
  admin = await userOf(world.accounts.admin.id)
  student = await userOf(world.accounts.student.id)
  fellow = await userOf(world.accounts.fellow.id)
}, 300_000)

afterAll(async () => {
  if (!payload) return
  await world?.cleanup()
  await cleanup(payload)
  await payload.destroy()
})

const writes = () => trustedWrites(payload, track)

describe('review-events: pane data', () => {
  it('the rows equal getReviewQueue in order', async () => {
    const rows = await reviewRows(payload, admin, 'en')
    const queue = await getReviewQueue(payload)
    expect(rows.map(({ kind, id }) => [kind, id])).toEqual(queue.map(({ kind, id }) => [kind, id]))
    expect(rows.map(({ id }) => id)).toEqual(
      expect.arrayContaining([world.course.id, world.articles.submitted.id, world.publication.id]),
    )
  })

  it('a non-admin throws', async () => {
    await expect(reviewRows(payload, student, 'en')).rejects.toThrow()
    await expect(reviewRows(payload, fellow, 'en')).rejects.toThrow()
    await expect(
      reviewPane(
        payload,
        student,
        { collection: 'articles', id: world.articles.submitted.id },
        'en',
      ),
    ).rejects.toThrow()
  })

  it('a missing document gives null', async () => {
    expect(
      await reviewPane(payload, admin, { collection: 'articles', id: 2_000_000_000 }, 'en'),
    ).toBeNull()
  })

  it('a first submission has no diff and shows its facts', async () => {
    const pane = await reviewPane(
      payload,
      admin,
      { collection: 'articles', id: world.articles.submitted.id },
      'en',
    )
    expect(pane).toMatchObject({
      waitsOnAdmin: true,
      asked: null,
      diff: { kind: 'none' },
      cycles: [],
      live: null,
      newFellows: [],
      facts: { kind: 'article', requestedTier: 'community', tagCount: 0, locales: ['en'] },
      read: { key: 'submitted', updatedAt: world.articles.submitted.updatedAt },
    })
    expect(pane?.byline).toHaveLength(1)
  })

  it('a course pane names the fellows who become fellows', async () => {
    const newcomer = await account(payload, track, 'student', 'pane-newcomer')
    const person = await payload.findByID({
      collection: 'people',
      id: Number(newcomer.person),
      depth: 0,
      overrideAccess: true,
    })
    const course = await writes().create('courses', {
      title: uniq('pane-course'),
      slug: uniq('pane-course'),
      course_type: 'THEMATIC',
      tier: 'owner',
      fellows: [world.accounts.fellow.person, newcomer.person],
      review: { status: 'draft' },
    })
    await writes().submit('courses', course)

    const pane = await reviewPane(payload, admin, { collection: 'courses', id: course }, 'en')
    expect(pane?.newFellows).toEqual([person.name])
    expect(pane?.facts).toMatchObject({ kind: 'course', courseType: 'THEMATIC', sessionCount: 0 })
    expect(pane?.byline).toHaveLength(2)
    expect(pane?.cycles.length).toBeGreaterThan(0)
    expect(pane?.cycles[0]).toEqual({ id: expect.any(Number), title: expect.any(String) })
    expect(pane?.live).toBeNull()
  })

  it('a decided item returns its pane with waitsOnAdmin false', async () => {
    const pane = await reviewPane(
      payload,
      admin,
      { collection: 'articles', id: world.articles.unsentEdits.id },
      'en',
    )
    expect(pane).toMatchObject({ waitsOnAdmin: false, asked: null, diff: { kind: 'none' } })
    expect(pane?.read.key).toBe('published_unsent')
  })

  it('a published edit waits with the changed title against the live row', async () => {
    const pane = await reviewPane(
      payload,
      admin,
      { collection: 'articles', id: world.articles.editsInReview.id },
      'en',
    )
    expect(pane).toMatchObject({ waitsOnAdmin: true, asked: 'changes' })
    expect(pane?.diff).toMatchObject({ kind: 'changes' })
    if (pane?.diff.kind !== 'changes') throw new Error('no changes')
    const [title] = pane.diff.changes
    expect(title).toMatchObject({ field: 'title', locale: 'en', kind: 'text' })
    expect(title && 'after' in title && title.after).toContain('edited')
  })

  it('a removal request asks for removal', async () => {
    const pane = await reviewPane(
      payload,
      admin,
      { collection: 'articles', id: world.articles.removalRequest.id },
      'en',
    )
    expect(pane).toMatchObject({ waitsOnAdmin: true, asked: 'removal' })
  })

  describe('after a round of changes', () => {
    const returned = async () => {
      const id = await writes().create('articles', {
        title: uniq('pane-round'),
        slug: uniq('pane-round'),
        authors: [world.accounts.student.person],
        tier: 'owner',
        review: { status: 'draft' },
      })
      await writes().submit('articles', id)
      await writes().decide('articles', id, 'changes_requested')
      await writes().edit('articles', id, { title: uniq('pane-round-second') })
      await writes().submit('articles', id)
      return id
    }

    it('the diff reads against the version the changes were asked on', async () => {
      const id = await returned()
      const pane = await reviewPane(payload, admin, { collection: 'articles', id }, 'en')
      expect(pane?.diff).toEqual({
        kind: 'changes',
        changes: [
          {
            field: 'title',
            locale: 'en',
            kind: 'text',
            before: uniq('pane-round'),
            after: uniq('pane-round-second'),
          },
        ],
      })
    })

    it('a version that is gone gives pruned', async () => {
      const id = await returned()
      const { docs } = await payload.find({
        collection: 'review-events',
        where: { article: { equals: id }, to: { equals: 'changes_requested' } },
        depth: 0,
        overrideAccess: true,
      })
      await payload.db.deleteVersions({
        collection: 'articles',
        where: { id: { equals: docs[0]!.version } },
      })
      const pane = await reviewPane(payload, admin, { collection: 'articles', id }, 'en')
      expect(pane?.diff).toEqual({ kind: 'pruned' })
    })
  })
})
