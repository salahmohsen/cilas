import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'

import { localServices } from '../testing/local-services.test-utils'
import { mockNetwork } from '../testing/msw-node.test-utils'
import { createTracker, uniq } from '../testing/payload.fixture'
import { trustedWrites, writePublishedArticle } from '../testing/portal-lists.fixture'
import { account } from '../testing/portal.fixture'
import { resendInbox } from '../testing/resend.test-utils'
import { rewriteNotificationLinks } from './rewrite-notification-links'

mockNetwork(resendInbox().handler, ...localServices)

const { track, cleanup } = createTracker()
let payload: Payload
let admin: number
let owner: number
let published: number
let submitted: number
const GONE = 2_000_000_000

const note = async (recipient: number, link: string) =>
  track(
    'notifications',
    await payload.create({
      collection: 'notifications',
      data: { recipient, kind: 'submitted', title: uniq('link-script'), link },
      overrideAccess: true,
    }),
  ).id

const linkOf = async (id: number) =>
  (
    await payload.findByID({
      collection: 'notifications',
      id,
      depth: 0,
      overrideAccess: true,
    })
  ).link

const rows = {} as Record<string, number>
const mine = () => ({ ids: Object.values(rows) })

beforeAll(async () => {
  payload = await getPayload({ config })
  const adminAccount = await account(payload, track, 'admin', 'link-script-admin')
  const ownerAccount = await account(payload, track, 'student', 'link-script-owner')
  admin = adminAccount.id
  owner = ownerAccount.id
  const writes = trustedWrites(payload, track)
  published = await writePublishedArticle(
    writes.create,
    Number(ownerAccount.person),
    uniq('link-script-live'),
  )
  submitted = await writes.create('articles', {
    title: uniq('link-script-submitted'),
    slug: uniq('link-script-submitted'),
    authors: [Number(ownerAccount.person)],
    tier: 'owner',
    review: { status: 'draft' },
  })
  await writes.submit('articles', submitted)

  rows.ownerPublished = await note(owner, `/admin/collections/articles/${published}`)
  rows.adminWaiting = await note(admin, `/admin/collections/articles/${submitted}`)
  rows.ownerWaiting = await note(owner, `/admin/collections/articles/${submitted}`)
  rows.adminSettled = await note(admin, `/admin/collections/articles/${published}`)
  rows.users = await note(admin, `/admin/collections/users/${owner}`)
  rows.gone = await note(admin, `/admin/collections/articles/${GONE}`)
  rows.applicants = await note(admin, '/admin/applicants?application=4')
}, 300_000)

afterAll(async () => {
  if (!payload) return
  await cleanup(payload)
  await payload.destroy()
})

describe('review-events: link script', () => {
  it('a dry run changes nothing and counts', async () => {
    const before = await Promise.all(Object.values(rows).map(linkOf))

    const result = await rewriteNotificationLinks(payload, { apply: false, ...mine() })

    expect(await Promise.all(Object.values(rows).map(linkOf))).toEqual(before)
    expect(result.scanned).toBe(Object.keys(rows).length)
    expect(result.changed).toBe(3)
    expect(result.skipped).toEqual({ users: 1, gone: 1, same: 2 })
    expect(result.samples.length).toBeLessThanOrEqual(10)
  })

  it("apply rewrites an owner's article link to /tower/articles/{id} and a waiting admin link to /tower/inbox?item=...", async () => {
    await rewriteNotificationLinks(payload, { apply: true, ...mine() })

    expect(await linkOf(rows.ownerPublished!)).toBe(`/tower/articles/${published}`)
    expect(await linkOf(rows.ownerWaiting!)).toBe(`/tower/articles/${submitted}`)
    expect(await linkOf(rows.adminWaiting!)).toBe(`/tower/inbox?item=articles:${submitted}`)
    expect(await linkOf(rows.adminSettled!)).toBe(`/admin/collections/articles/${published}`)
  })

  it('users links and gone documents are skipped', async () => {
    await rewriteNotificationLinks(payload, { apply: true, ...mine() })
    expect(await linkOf(rows.users!)).toBe(`/admin/collections/users/${owner}`)
    expect(await linkOf(rows.gone!)).toBe(`/admin/collections/articles/${GONE}`)
    expect(await linkOf(rows.applicants!)).toBe('/admin/applicants?application=4')
  })

  it('a second run changes none of these rows again', async () => {
    await rewriteNotificationLinks(payload, { apply: true, ...mine() })
    const before = await Promise.all(Object.values(rows).map(linkOf))
    const again = await rewriteNotificationLinks(payload, { apply: true, ...mine() })
    expect(again.changed).toBe(0)
    expect(await Promise.all(Object.values(rows).map(linkOf))).toEqual(before)
  })
})
