import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import type { User } from '@/payload-types'

import { localServices } from '../../../testing/local-services.test-utils'
import { mockNetwork } from '../../../testing/msw-node.test-utils'
import { createTracker, uniq } from '../../../testing/payload.fixture'
import { trustedWrites, writePublishedArticle } from '../../../testing/portal-lists.fixture'
import { account } from '../../../testing/portal.fixture'
import { resendInbox } from '../../../testing/resend.test-utils'
import { reviewHistoryFor } from '@/lib/review-history'
import { readDocument } from './read-document'

mockNetwork(resendInbox().handler, ...localServices)

const { track, cleanup } = createTracker()
let payload: Payload
let admin: User
let owner: User
let other: User
let fellow: User
let otherFellow: User

const userOf = async (key: Parameters<typeof account>[2], name: string) => {
  const { id } = await account(payload, track, key, name)
  return payload.findByID({ collection: 'users', id, depth: 0, overrideAccess: true })
}

beforeAll(async () => {
  payload = await getPayload({ config })
  admin = await userOf('admin', 'read-doc-admin')
  owner = await userOf('student', 'read-doc-owner')
  other = await userOf('student', 'read-doc-other')
  fellow = await userOf('fellow', 'read-doc-fellow')
  otherFellow = await userOf('fellow', 'read-doc-other-fellow')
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

const publishedArticle = (label: string, authors = [Number(owner.person)]) =>
  writePublishedArticle(writes().create, authors[0]!, uniq(label), { authors })

const courseOf = (label: string, fellows: User[]) =>
  writes().create('courses', {
    title: uniq(label),
    slug: uniq(label),
    course_type: 'THEMATIC',
    tier: 'owner',
    fellows: fellows.map(({ person }) => Number(person)),
    review: { status: 'draft' },
  })

const read = (user: User, collection: 'articles' | 'courses', id: number, locale = 'en' as const) =>
  readDocument(payload, user, { collection, id }, locale)

const versionsOf = async (collection: 'articles' | 'courses', id: number) => {
  const { docs } = await payload.findVersions({
    collection,
    where: { parent: { equals: id } },
    depth: 0,
    pagination: false,
    sort: '-id',
  })
  return docs
}

describe('review-events: readDocument', () => {
  it('the owner reads a draft', async () => {
    const id = await draftArticle('read-doc-draft')
    const read1 = await read(owner, 'articles', id)

    expect(read1).toMatchObject({ key: 'draft', main: { id }, sessions: [] })
    const [version] = await versionsOf('articles', id)
    expect(read1?.latestVersionId).toBe(version!.id)
    expect(read1?.updatedAt).toBe(version!.updatedAt)
  })

  it('the history comes with the read, oldest first', async () => {
    const id = await draftArticle('read-doc-history')
    const read1 = await read(owner, 'articles', id)
    expect(read1?.history).toEqual(await reviewHistoryFor(payload, 'articles', id, owner, 'en'))
  })

  it('an admin reads it', async () => {
    const id = await draftArticle('read-doc-admin')
    expect(await read(admin, 'articles', id)).toMatchObject({ key: 'draft', main: { id } })
  })

  it('another member gets null on a published article', async () => {
    const id = await publishedArticle('read-doc-published')
    expect(
      (await payload.findByID({ collection: 'articles', id, user: other, overrideAccess: false }))
        .id,
    ).toBe(id)

    expect(await read(other, 'articles', id)).toBeNull()
    expect(await read(owner, 'articles', id)).toMatchObject({ key: 'published' })
  })

  it('an author removed in the latest copy gets null', async () => {
    const id = await publishedArticle('read-doc-removed', [
      Number(owner.person),
      Number(other.person),
    ])
    expect(await read(other, 'articles', id)).not.toBeNull()

    await writes().edit('articles', id, { authors: [Number(owner.person)] })

    expect(await read(other, 'articles', id)).toBeNull()
    expect(await read(owner, 'articles', id)).not.toBeNull()
  })

  it('an owner added only in the latest draft of a never-published article reads it', async () => {
    const id = await draftArticle('read-doc-added')
    expect(await read(other, 'articles', id)).toBeNull()

    await writes().edit('articles', id, { authors: [Number(owner.person), Number(other.person)] })

    expect(await read(other, 'articles', id)).toMatchObject({ key: 'draft', main: { id } })
  })

  it('a student gets null for a course of someone else', async () => {
    const id = await courseOf('read-doc-course', [fellow])

    expect(await read(owner, 'courses', id)).toBeNull()
    expect(await read(otherFellow, 'courses', id)).toBeNull()
    expect(await read(fellow, 'courses', id)).toMatchObject({ key: 'draft', main: { id } })
  })

  it('latest has the parent id and the version number is kept apart', async () => {
    const id = await publishedArticle('read-doc-latest')
    await writes().edit('articles', id, { title: uniq('read-doc-latest-edited') })

    const result = await read(owner, 'articles', id)
    expect(result).toMatchObject({ key: 'published_unsent', latest: { id, _status: 'draft' } })
    expect(result?.latestVersionId).not.toBe(id)
    expect(result?.main.title).toBe(uniq('read-doc-latest'))
    expect(result?.latest.title).toBe(uniq('read-doc-latest-edited'))
  })

  it('an edit in the other language still counts as unsent', async () => {
    const id = await publishedArticle('read-doc-other-locale')
    await payload.update({
      collection: 'articles',
      id,
      draft: true,
      locale: 'ar',
      data: { title: 'عنوان معدّل' },
      overrideAccess: true,
    })

    expect(await read(owner, 'articles', id, 'en')).toMatchObject({ key: 'published_unsent' })
  })

  it('a course comes with its sessions', async () => {
    const id = await courseOf('read-doc-sessions', [fellow])
    for (const [index, date] of ['2035-03-04', '2035-03-11'].entries()) {
      track(
        'sessions',
        await payload.create({
          collection: 'sessions',
          data: {
            course: id,
            title: `Session ${index}`,
            meetings: [{ date, start_time: '10:00', end_time: '12:00' }],
          },
          overrideAccess: true,
        }),
      )
    }

    const result = await read(fellow, 'courses', id)
    expect(result?.sessions.map(({ title }) => title)).toEqual(['Session 0', 'Session 1'])
  })

  it('a fellow added only in the latest draft gets the sessions, a non-owner gets null', async () => {
    const id = await courseOf('read-doc-added-fellow', [fellow])
    track(
      'sessions',
      await payload.create({
        collection: 'sessions',
        data: {
          course: id,
          title: 'Added fellow session',
          meetings: [{ date: '2035-04-01', start_time: '10:00', end_time: '12:00' }],
        },
        overrideAccess: true,
      }),
    )
    expect(await read(otherFellow, 'courses', id)).toBeNull()

    await writes().edit('courses', id, {
      fellows: [Number(fellow.person), Number(otherFellow.person)],
    })

    const result = await read(otherFellow, 'courses', id)
    expect(result?.sessions.map(({ title }) => title)).toEqual(['Added fellow session'])
    expect(await read(owner, 'courses', id)).toBeNull()
  })

  it('a document with no version row reads as not found', async () => {
    const id = await draftArticle('read-doc-no-version')
    await payload.db.pool.query('DELETE FROM "_articles_v" WHERE parent_id = $1', [id])

    expect(await read(owner, 'articles', id)).toBeNull()
    expect(await read(admin, 'articles', id)).toBeNull()
  })
})
