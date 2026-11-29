import { getPayload, handleEndpoints, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { personOf } from '@/access'
import { consentAccept } from '@/lib/spaces-write'
import config from '@/payload.config'

import { createTracker, lockSpacesMode, uniq, uniqEmail } from '../../testing/payload.fixture'

let payload: Payload
let unlock: () => Promise<void>
const { track, cleanup } = createTracker()

const create = async (collection: string, data: Record<string, unknown>) => {
  const row = (await payload.create({
    collection: collection as never,
    data: data as never,
    overrideAccess: true,
  })) as { id: number }
  track(collection, row.id)
  return row.id
}

const remaining = async (collection: string, id: number) =>
  (
    await payload.count({
      collection: collection as never,
      where: { id: { equals: id } },
      overrideAccess: true,
    })
  ).totalDocs

const member = async (name: string) => {
  const user = await payload.create({
    collection: 'users',
    data: { email: uniqEmail(name), password: 'probe-probe', roles: ['member'] },
    overrideAccess: true,
  })
  track('users', user)
  return user
}

const discussion = async (space: number, author: number) =>
  create('space-posts', { space, author, kind: 'discussion', body: 'hello' })

describe('foreign keys of required relationships', () => {
  let space: number
  let author: number

  beforeAll(async () => {
    unlock = await lockSpacesMode()
    payload = await getPayload({ config: await (config as never as Promise<typeof config>) })
    space = await create('spaces', { kind: 'community' })
    author = await create('people', { name: 'Fk Author', slug: uniq('fk-author') })
  }, 600_000)

  afterAll(async () => {
    await cleanup(payload)
    await payload.destroy()
    await unlock()
  })

  it('leaves no required column that the database would set to null', async () => {
    const { rows } = await payload.db.pool.query(`
      SELECT c.conrelid::regclass::text || '.' || a.attname AS "column"
      FROM pg_constraint c
      JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
      WHERE c.contype = 'f' AND c.confdeltype = 'n' AND a.attnotnull
      ORDER BY 1`)
    expect(rows).toEqual([])
  })

  it('deletes an account with everything that only it owns', async () => {
    const user = await member('fk-owner')
    const post = await discussion(space, author)
    const owned: [string, number][] = [
      [
        'payload-mcp-api-keys',
        await create('payload-mcp-api-keys', { user: user.id, label: uniq('fk key') }),
      ],
      ['space-preferences', await create('space-preferences', { account: user.id })],
      [
        'space-reactions',
        await create('space-reactions', { space, account: user.id, reaction: 'agree', post }),
      ],
      [
        'space-votes',
        await create('space-votes', { space, account: user.id, post, option: 'one' }),
      ],
      [
        'space-rsvps',
        await create('space-rsvps', { space, account: user.id, post, status: 'going' }),
      ],
      [
        'push-subscriptions',
        await create('push-subscriptions', {
          user: user.id,
          endpoint: `https://push.cilas.test/${uniq('fk')}`,
          p256dh: 'p',
          auth: 'a',
        }),
      ],
      [
        'notifications',
        await create('notifications', {
          recipient: user.id,
          kind: 'comment',
          title: 'T',
          link: '/en/spaces',
        }),
      ],
    ]

    await payload.delete({ collection: 'users', id: user.id, overrideAccess: true })

    for (const [collection, id] of owned)
      expect(await remaining(collection, id), collection).toBe(0)
    expect(await remaining('space-posts', post)).toBe(1)
  })

  it('keeps the consent record of a deleted account, with the person who accepted', async () => {
    const user = await member('fk-consent')
    const reader = await member('fk-consent-reader')
    expect((await consentAccept({ payload, user })).ok).toBe(true)
    const {
      docs: [accepted],
    } = await payload.find({
      collection: 'space-consents',
      where: { account: { equals: user.id } },
      depth: 0,
      overrideAccess: true,
    })
    track('space-consents', accepted!.id)
    expect(accepted!.person).toBe(personOf(user))

    await payload.delete({ collection: 'users', id: user.id, overrideAccess: true })

    const kept = await payload.findByID({
      collection: 'space-consents',
      id: accepted!.id,
      depth: 0,
      overrideAccess: true,
    })
    expect(kept.account ?? null).toBeNull()
    expect(kept.person).toBe(personOf(user))
    const asStranger = (request: Request) => handleEndpoints({ config, request })
    const anonymous = await asStranger(
      new Request(`http://localhost:3000/api/space-consents?where[id][equals]=${accepted!.id}`),
    )
    expect(((await anonymous.json()) as { docs?: unknown[] }).docs ?? []).toEqual([])
    const seen = await payload.find({
      collection: 'space-consents',
      where: { id: { equals: accepted!.id } },
      user: reader,
      overrideAccess: false,
    })
    expect(seen.docs).toEqual([])
  })

  it('drops votes and RSVPs with a space post deleted in the database', async () => {
    const user = await member('fk-reader')
    const post = await discussion(space, author)
    const dependents: [string, number][] = [
      [
        'space-votes',
        await create('space-votes', { space, account: user.id, post, option: 'one' }),
      ],
      [
        'space-rsvps',
        await create('space-rsvps', { space, account: user.id, post, status: 'going' }),
      ],
    ]

    await payload.db.deleteVersions({
      collection: 'space-posts',
      where: { parent: { equals: post } },
    })
    await payload.db.deleteOne({ collection: 'space-posts', where: { id: { equals: post } } })

    for (const [collection, id] of dependents)
      expect(await remaining(collection, id), collection).toBe(0)
  })

  it('refuses to delete a place that still has a cycle', async () => {
    const place = await create('places', {
      name: 'Fk Place',
      slug: uniq('fk-place'),
      city: uniq('Fk City'),
    })
    await create('cycles', {
      season: 'spring',
      start_year: 2033,
      place,
      start_date: '2033-03-04',
    })

    const email = uniqEmail('fk-admin')
    track(
      'users',
      await payload.create({
        collection: 'users',
        data: { email, password: 'probe-probe', roles: ['admin'] },
        overrideAccess: true,
      }),
    )
    const { token } = await payload.login({
      collection: 'users',
      data: { email, password: 'probe-probe' },
    })

    const response = await handleEndpoints({
      config,
      request: new Request(`http://localhost:3000/api/places/${place}`, {
        method: 'DELETE',
        headers: { Authorization: `JWT ${token}` },
      }),
    })

    expect(response.status).toBe(409)
    expect(await response.json()).toEqual({
      errors: [{ message: 'Other records still use this (cycles). Delete or change them first.' }],
    })
    expect(await remaining('places', place)).toBe(1)
  })

  it('deletes an enrollment that an application result names', async () => {
    const place = await create('places', {
      name: 'Fk Outcome Place',
      slug: uniq('fk-outcome-place'),
      city: uniq('Fk Outcome City'),
    })
    const cycle = await create('cycles', {
      season: 'spring',
      start_year: 2034,
      place,
      start_date: '2034-03-04',
    })
    const course = await create('courses', {
      title: 'Fk Outcome Course',
      slug: uniq('fk-outcome-course'),
      course_type: 'THEMATIC',
      tier: 'owner',
      cycle,
      registration: { mode: 'closed' },
      _status: 'published',
    })
    const person = await create('people', { name: 'Fk Student', slug: uniq('fk-student') })
    const enrollment = await create('enrollments', {
      person,
      course,
      status: 'accepted',
      source: 'registration_form',
    })
    const form = (await payload.db.create({
      collection: 'forms',
      data: { title: uniq('Fk form') },
    })) as { id: number }
    track('forms', form.id)
    const submission = (await payload.db.create({
      collection: 'form-submissions',
      data: {
        form: form.id,
        result: { enrollment_outcomes: [{ id: uniq('fk-outcome'), enrollment, created: true }] },
      },
    })) as { id: number }
    track('form-submissions', submission.id)

    await payload.delete({ collection: 'enrollments', id: enrollment, overrideAccess: true })

    const kept = await payload.findByID({
      collection: 'form-submissions',
      id: submission.id,
      depth: 0,
      overrideAccess: true,
    })
    expect(kept.result?.enrollment_outcomes ?? []).toEqual([])
  })
})
