import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { notify } from '@/lib/notify'
import config from '@/payload.config'

import { createTracker, uniqEmail } from '../../testing/payload.fixture'

let payload: Payload
const { track, cleanup } = createTracker()

let account: number

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  account = track(
    'users',
    await payload.create({
      collection: 'users',
      data: { email: uniqEmail('notify'), password: crypto.randomUUID(), roles: ['fellow'] },
      overrideAccess: true,
    }),
  ).id
})

afterAll(() => cleanup(payload))

describe('notify', () => {
  it('leaves one notification per account, and a failure never throws', async () => {
    const missing = 2_147_000_000
    const logged = vi.spyOn(payload.logger, 'error')
    await notify(payload, [account, account, missing], {
      kind: 'submitted',
      description: 'A course waits for review: “Test”',
      link: '/admin/x',
    })
    const { docs } = await payload.find({
      collection: 'notifications',
      where: { recipient: { equals: account } },
      overrideAccess: true,
    })
    expect(docs).toHaveLength(1)
    expect(docs[0]).toMatchObject({
      kind: 'submitted',
      title: 'Review requested',
      description: 'A course waits for review: “Test”',
      link: '/admin/x',
    })
    expect(logged).toHaveBeenCalledTimes(1)
    logged.mockRestore()
  })
})

describe('notify about one item', () => {
  const rows = async (item: string[]) =>
    (
      await payload.find({
        collection: 'notifications',
        where: { and: [{ recipient: { equals: account } }, { link: { in: item } }] },
        sort: '-createdAt',
        overrideAccess: true,
      })
    ).docs

  it('keeps one unread row for an item, updates and raises it, and starts a new row once it is read', async () => {
    const item = [`/admin/collections/articles/${account}`, `/spaces/review/articles/${account}`]
    await notify(payload, [account], {
      kind: 'submitted',
      description: 'First',
      link: item[1],
      item,
    })
    const [first] = await rows(item)
    await payload.update({
      collection: 'notifications',
      id: first!.id,
      data: { createdAt: '2026-01-01T00:00:00.000Z' },
      overrideAccess: true,
    })
    await notify(payload, [account], {
      kind: 'withdrawn',
      description: 'Second',
      link: item[0],
      item,
    })
    const updated = await rows(item)
    expect(updated).toHaveLength(1)
    expect(updated[0]).toMatchObject({
      id: first!.id,
      kind: 'withdrawn',
      description: 'Second',
      link: item[0],
    })
    expect(Date.parse(updated[0]!.createdAt)).toBeGreaterThan(
      Date.parse('2026-01-01T00:00:00.000Z'),
    )

    await payload.update({
      collection: 'notifications',
      id: first!.id,
      data: { read_at: new Date().toISOString() },
      overrideAccess: true,
    })
    await notify(payload, [account], {
      kind: 'submitted',
      description: 'Third',
      link: item[1],
      item,
    })
    expect((await rows(item)).map((row) => row.description)).toEqual(['Third', 'Second'])
  })
})

describe('peoplePagesOf', () => {
  it('keeps every page on unless an admin turned it off', async () => {
    const { livePeoplePages, peoplePagesOf } = await import('@/lib/people-pages')
    const on = peoplePagesOf({ governance: false, fellows: null })
    expect(on).toEqual({ fellows: true, cilasians: true, governance: false })
    expect(livePeoplePages(on).map((p) => p.key)).toEqual(['fellows', 'cilasians'])
  })
})
