import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { loadCalendarItems } from '@/actions/load-calendar-items'
import { saveScheduleEdits } from '@/actions/save-schedule-edits'
import config from '@/payload.config'
import type { User } from '@/payload-types'

import { localServices } from '../../testing/local-services.test-utils'
import { mockNetwork } from '../../testing/msw-node.test-utils'
import { runInRequest } from '../../testing/next-request.test-utils'
import { createTracker, uniq, uniqEmail } from '../../testing/payload.fixture'
import { rest } from '../../testing/payload-rest.test-utils'
import { signedInHeaders } from '../../testing/reader.test-utils'
import { resendInbox } from '../../testing/resend.test-utils'

mockNetwork(resendInbox().handler, ...localServices)

let payload: Payload
const { track, cleanup } = createTracker()

let fellow: User
let admin: User
let cycle: number
const passwords = new Map<number, string>()

const makeUser = async (base: string, roles: User['roles']) => {
  const person = track(
    'people',
    await payload.create({
      collection: 'people',
      data: { name: base, slug: uniq(base) },
      overrideAccess: true,
    }),
  ).id
  const password = crypto.randomUUID()
  const user = track(
    'users',
    (await payload.create({
      collection: 'users',
      data: { email: uniqEmail(base), password, roles, person },
      overrideAccess: true,
    })) as unknown as User,
  )
  passwords.set(user.id, password)
  return user
}

const as = (user: User) => ({ user, overrideAccess: false }) as const
const tokenOf = async (user: User) =>
  (
    await payload.login({
      collection: 'users',
      data: { email: user.email, password: passwords.get(user.id)! },
    })
  ).token ?? ''

const description = {
  root: {
    type: 'root',
    format: '',
    indent: 0,
    version: 1,
    direction: 'ltr',
    children: [
      {
        type: 'paragraph',
        format: '',
        indent: 0,
        version: 1,
        direction: 'ltr',
        textFormat: 0,
        children: [
          {
            type: 'text',
            text: 'What we read.',
            format: 0,
            mode: 'normal',
            style: '',
            detail: 0,
            version: 1,
          },
        ],
      },
    ],
  },
} as never

const neverPublishedCourseWithASession = async () => {
  const course = track(
    'courses',
    await payload.create({
      collection: 'courses',
      data: { title: uniq('Lock course'), course_type: 'THEMATIC', description },
      draft: true,
      locale: 'en',
      ...as(fellow),
    }),
  ).id
  const session = track(
    'sessions',
    await payload.create({
      collection: 'sessions',
      data: { course, title: 'Locked session' },
      overrideAccess: true,
    }),
  ).id
  return { course, session }
}

const submit = (id: number) =>
  payload.update({
    collection: 'courses',
    id,
    data: { _status: 'draft', review: { status: 'submitted' } },
    locale: 'en',
    ...as(fellow),
  })

const decide = (id: number, status: 'rejected' | 'changes_requested') =>
  payload.update({
    collection: 'courses',
    id,
    data: { _status: 'draft', review: { status, review_note: 'A note' } },
    locale: 'en',
    ...as(admin),
  })

const rename = (session: number, user: User) =>
  payload.update({ collection: 'sessions', id: session, data: { title: 'Renamed' }, ...as(user) })

const sessionCount = async (course: number) =>
  (
    await payload.count({
      collection: 'sessions',
      where: { course: { equals: course } },
      overrideAccess: true,
    })
  ).totalDocs

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  fellow = await makeUser('lock-fellow', ['fellow'])
  admin = await makeUser('lock-admin', ['admin'])
  const place = track(
    'places',
    await payload.create({
      collection: 'places',
      data: { name: 'Lock place', slug: uniq('lock-place'), city: uniq('Lock') },
      overrideAccess: true,
    }),
  ).id
  cycle = track(
    'cycles',
    await payload.create({
      collection: 'cycles',
      data: { season: 'fall', start_year: 2036, place, start_date: '2036-10-04' },
      overrideAccess: true,
    }),
  ).id
})

afterAll(async () => {
  await cleanup(payload)
  await payload.destroy()
})

describe('course-proposal: session lock', () => {
  it("refuses a fellow's session update on a submitted, never-published course", async () => {
    const { course, session } = await neverPublishedCourseWithASession()
    await submit(course)
    await expect(rename(session, fellow)).rejects.toThrow()
  })

  it("refuses a fellow's session update on a declined, never-published course", async () => {
    const { course, session } = await neverPublishedCourseWithASession()
    await submit(course)
    await decide(course, 'rejected')
    await expect(rename(session, fellow)).rejects.toThrow()
  })

  it("refuses a fellow's session delete on a submitted course", async () => {
    const { course, session } = await neverPublishedCourseWithASession()
    await submit(course)
    await expect(
      payload.delete({ collection: 'sessions', id: session, ...as(fellow) }),
    ).rejects.toThrow()
    expect(await sessionCount(course)).toBe(1)
  })

  it("refuses a fellow's session create on a submitted course", async () => {
    const { course } = await neverPublishedCourseWithASession()
    await submit(course)
    await expect(
      payload.create({ collection: 'sessions', data: { course, title: 'New' }, ...as(fellow) }),
    ).rejects.toThrow()
    expect(await sessionCount(course)).toBe(1)
  })

  it('lets a fellow update a session of a draft course, and of one sent back for changes', async () => {
    const draft = await neverPublishedCourseWithASession()
    await expect(rename(draft.session, fellow)).resolves.toMatchObject({ title: 'Renamed' })
    const returned = await neverPublishedCourseWithASession()
    await submit(returned.course)
    await decide(returned.course, 'changes_requested')
    await expect(rename(returned.session, fellow)).resolves.toMatchObject({ title: 'Renamed' })
  })

  it('lets a fellow update a session of a live course whose draft copy is submitted', async () => {
    const { course, session } = await neverPublishedCourseWithASession()
    await payload.update({
      collection: 'courses',
      id: course,
      data: {
        cycle,
        registration: { mode: 'closed' },
        _status: 'published',
        review: { status: 'approved' },
      },
      locale: 'en',
      overrideAccess: true,
    })
    await payload.update({
      collection: 'courses',
      id: course,
      data: { title: 'Changed while live' },
      draft: true,
      locale: 'en',
      ...as(fellow),
    })
    await submit(course)
    await expect(rename(session, fellow)).resolves.toMatchObject({ title: 'Renamed' })
  })

  it('lets an admin update a session of a submitted course', async () => {
    const { course, session } = await neverPublishedCourseWithASession()
    await submit(course)
    await expect(rename(session, admin)).resolves.toMatchObject({ title: 'Renamed' })
  })

  it('loads the calendar of a submitted course read only and refuses its save', async () => {
    const { course } = await neverPublishedCourseWithASession()
    await submit(course)
    const headers = await signedInHeaders(payload, {
      email: fellow.email,
      password: passwords.get(fellow.id)!,
    })
    const parent = { kind: 'course', id: String(course) }
    const loaded = (await runInRequest(() => loadCalendarItems(parent, 'en'), { headers })).result
    expect(loaded).toMatchObject({ ok: true, canEdit: false })
    const saved = (
      await runInRequest(
        () =>
          saveScheduleEdits({
            calendar: {
              parent,
              changes: [
                {
                  op: 'create-item',
                  kind: 'session',
                  blocks: [
                    { blockId: 'new', date: '2036-10-05', start_time: '10:00', end_time: '12:00' },
                  ],
                },
              ],
            },
            details: [],
          }),
        { headers },
      )
    ).result
    expect(saved).toEqual({ ok: false, error: { code: 'forbidden' } })
    expect(await sessionCount(course)).toBe(1)
  })

  it("answers a fellow's REST PATCH and POST to sessions of a submitted course with 403", async () => {
    const { course, session } = await neverPublishedCourseWithASession()
    await submit(course)
    const token = await tokenOf(fellow)
    const patch = await rest('PATCH', `sessions/${session}`, { token, json: { title: 'Renamed' } })
    expect(patch.status).toBe(403)
    const post = await rest('POST', 'sessions', { token, json: { course, title: 'New' } })
    expect(post.status).toBe(403)
    expect(await sessionCount(course)).toBe(1)
  })

  it("still deletes a declined course's sessions on the owner's delete", async () => {
    const { course } = await neverPublishedCourseWithASession()
    await submit(course)
    await decide(course, 'rejected')
    const response = await rest('POST', `courses/${course}/delete`, {
      token: await tokenOf(fellow),
    })
    expect(response.status).toBe(200)
    expect(await sessionCount(course)).toBe(0)
  })
})
