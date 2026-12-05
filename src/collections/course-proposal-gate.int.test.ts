import {
  createLocalReq,
  getPayload,
  type Payload,
  type RichTextField,
  ValidationError,
} from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { submitGapOf } from '@/lib/course-submit-check'
import { ownerMove } from '@/lib/owner-moves'
import config from '@/payload.config'
import type { User } from '@/payload-types'

import { localServices } from '../../testing/local-services.test-utils'
import { mockNetwork } from '../../testing/msw-node.test-utils'
import { createTracker, uniq, uniqEmail } from '../../testing/payload.fixture'
import { rest } from '../../testing/payload-rest.test-utils'
import { resendInbox } from '../../testing/resend.test-utils'
import { richText } from '../../testing/rich-text.fixture'

mockNetwork(resendInbox().handler, ...localServices)

let payload: Payload
const { track, cleanup } = createTracker()

let fellow: User
let admin: User
let password: string
let cycle: number

const as = (user: User) => ({ user, overrideAccess: false }) as const

type Draft = {
  en?: { title?: string; description?: string }
  ar?: { title?: string; description?: string }
  course_type?: 'THEMATIC' | null
  sessions?: number
}

const draftCourse = async ({ en, ar, course_type = 'THEMATIC', sessions = 1 }: Draft) => {
  const id = track(
    'courses',
    await payload.create({
      collection: 'courses',
      data: {
        title: en?.title ?? '',
        ...(en?.description ? { description: richText(en.description) } : {}),
        ...(course_type ? { course_type } : {}),
      } as never,
      draft: true,
      locale: 'en',
      ...as(fellow),
    }),
  ).id
  if (ar)
    await payload.update({
      collection: 'courses',
      id,
      data: {
        ...(ar.title ? { title: ar.title } : {}),
        ...(ar.description ? { description: richText(ar.description) } : {}),
      },
      draft: true,
      locale: 'ar',
      ...as(fellow),
    })
  for (let n = 0; n < sessions; n += 1)
    track(
      'sessions',
      await payload.create({
        collection: 'sessions',
        data: { course: id, title: `Session ${n + 1}` },
        overrideAccess: true,
      }),
    )
  return id
}

const submit = (id: number, locale: 'en' | 'ar', user = fellow) =>
  payload.update({
    collection: 'courses',
    id,
    data: { _status: 'draft', review: { status: 'submitted' } },
    locale,
    ...as(user),
  })

const refusedPaths = async (work: Promise<unknown>) => {
  const error = await work.then(
    () => null,
    (caught: unknown) => caught,
  )
  expect(error).toBeInstanceOf(ValidationError)
  return (error as ValidationError).data.errors.map(({ path }) => path)
}

const statusOf = async (id: number) =>
  (await payload.findByID({ collection: 'courses', id, depth: 0, overrideAccess: true })).review
    ?.status

const tokenOf = async (user: User) =>
  (await payload.login({ collection: 'users', data: { email: user.email, password } })).token ?? ''

const sessionPathsOf = async (response: Response) => {
  const body = (await response.json()) as {
    errors: { data?: { errors?: { path: string }[] } }[]
  }
  return body.errors.flatMap((error) => error.data?.errors ?? []).map(({ path }) => path)
}

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  password = crypto.randomUUID()
  const person = track(
    'people',
    await payload.create({
      collection: 'people',
      data: { name: 'Gate Fellow', slug: uniq('gate-fellow') },
      overrideAccess: true,
    }),
  ).id
  fellow = track(
    'users',
    (await payload.create({
      collection: 'users',
      data: { email: uniqEmail('gate-fellow'), password, roles: ['fellow'], person },
      overrideAccess: true,
    })) as unknown as User,
  )
  admin = track(
    'users',
    (await payload.create({
      collection: 'users',
      data: { email: uniqEmail('gate-admin'), password: crypto.randomUUID(), roles: ['admin'] },
      overrideAccess: true,
    })) as unknown as User,
  )
  const place = track(
    'places',
    await payload.create({
      collection: 'places',
      data: { name: 'Gate place', slug: uniq('gate-place'), city: uniq('Gate') },
      overrideAccess: true,
    }),
  ).id
  cycle = track(
    'cycles',
    await payload.create({
      collection: 'cycles',
      data: { season: 'fall', start_year: 2037, place, start_date: '2037-10-04' },
      overrideAccess: true,
    }),
  ).id
})

afterAll(async () => {
  await cleanup(payload)
  await payload.destroy()
})

describe('course-proposal: submit gate', () => {
  it('refuses a submit with no description', async () => {
    const id = await draftCourse({ en: { title: 'Untold' } })
    expect(await refusedPaths(submit(id, 'en'))).toEqual(['description'])
    expect(await statusOf(id)).not.toBe('submitted')
  })

  it('refuses a submit with no session', async () => {
    const id = await draftCourse({ en: { title: 'Empty', description: 'About' }, sessions: 0 })
    expect(await refusedPaths(submit(id, 'en'))).toEqual(['syllabus'])
  })

  it('refuses a title in English with a description in Arabic only', async () => {
    const id = await draftCourse({ en: { title: 'Split' }, ar: { description: 'وصف' } })
    expect(await refusedPaths(submit(id, 'en'))).toEqual(['description'])
  })

  it.each(['en', 'ar'] as const)(
    'accepts a title and description in Arabic only, submitted in %s, and its withdraw',
    async (locale) => {
      const id = await draftCourse({ ar: { title: `عنوان ${locale}`, description: 'وصف' } })
      await submit(id, locale)
      expect(await statusOf(id)).toBe('submitted')
      const { slug } = await payload.findByID({ collection: 'courses', id, overrideAccess: true })
      expect(slug).toBe(`anwan-${locale}`)
      expect(
        await ownerMove(payload, fellow, { collection: 'courses', id }, { move: 'withdraw' }),
      ).toEqual({ ok: true })
      expect(await statusOf(id)).toBe('draft')
    },
  )

  it('an owner send names what the course still needs', async () => {
    const id = await draftCourse({ en: { title: 'Bare' }, sessions: 0 })
    expect(
      await ownerMove(payload, fellow, { collection: 'courses', id }, { move: 'send' }),
    ).toEqual({ ok: false, reason: 'incomplete', missing: ['description', 'syllabus'] })
  })

  it('refuses a REST submit the same way', async () => {
    const id = await draftCourse({ en: { title: 'Rest', description: 'About' }, sessions: 0 })
    const response = await rest('PATCH', `courses/${id}?locale=en`, {
      token: await tokenOf(fellow),
      json: { _status: 'draft', review: { status: 'submitted' } },
    })
    expect(response.status).toBe(400)
    expect(await sessionPathsOf(response)).toEqual(['syllabus'])
  })

  it('refuses a REST submit in every language that empties the title and description', async () => {
    const id = await draftCourse({ en: { title: 'Full', description: 'About' } })
    const response = await rest('PATCH', `courses/${id}?locale=all`, {
      token: await tokenOf(fellow),
      json: {
        _status: 'draft',
        title: { en: '', ar: '' },
        description: { en: null, ar: null },
        review: { status: 'submitted' },
      },
    })
    expect(response.status).toBe(400)
    expect(await sessionPathsOf(response)).toEqual(['title', 'description'])
    expect(await statusOf(id)).not.toBe('submitted')
  })

  it('passes a REST submit in every language that writes the missing description', async () => {
    const id = await draftCourse({ en: { title: 'Not described yet' } })
    const response = await rest('PATCH', `courses/${id}?locale=all`, {
      token: await tokenOf(fellow),
      json: {
        _status: 'draft',
        description: { en: richText('Now described'), ar: null },
        review: { status: 'submitted' },
      },
    })
    expect(response.status).toBe(200)
    expect(await statusOf(id)).toBe('submitted')
  })

  it('refuses a full save in every language that empties both titles', async () => {
    const id = await draftCourse({
      en: { title: 'Both titles', description: 'About' },
      ar: { title: 'العنوانان' },
    })
    const response = await rest('PATCH', `courses/${id}?locale=all`, {
      token: await tokenOf(fellow),
      json: { _status: 'draft', title: { en: '', ar: '' } },
    })
    expect(response.status).toBe(400)
    expect(await sessionPathsOf(response)).toContain('title')
  })

  it('refuses a REST create at submitted for having no session', async () => {
    const response = await rest('POST', 'courses?locale=en', {
      token: await tokenOf(fellow),
      json: {
        title: 'Born submitted',
        description: richText('About'),
        course_type: 'THEMATIC',
        review: { status: 'submitted' },
      },
    })
    expect(response.status).toBe(400)
    expect(await sessionPathsOf(response)).toEqual(['syllabus'])
  })

  it('refuses a submit with no course type', async () => {
    const id = await draftCourse({
      en: { title: 'Typeless', description: 'About' },
      course_type: null,
    })
    expect(await refusedPaths(submit(id, 'en'))).toEqual(['course_type'])
  })

  it("does not gate an admin's move to submitted", async () => {
    const id = await draftCourse({ en: { title: 'Admin', description: 'About' }, sessions: 0 })
    await submit(id, 'en', admin)
    expect(await statusOf(id)).toBe('submitted')
  })

  it("does not gate a live course's edit submission", async () => {
    const id = await draftCourse({ en: { title: 'Live', description: 'About' } })
    await payload.update({
      collection: 'courses',
      id,
      data: {
        cycle,
        registration: { mode: 'closed' },
        _status: 'published',
        review: { status: 'approved' },
      },
      locale: 'en',
      overrideAccess: true,
    })
    await payload.delete({
      collection: 'sessions',
      where: { course: { equals: id } },
      overrideAccess: true,
    })
    await payload.update({
      collection: 'courses',
      id,
      data: { title: 'Live, changed' },
      draft: true,
      locale: 'en',
      ...as(fellow),
    })
    await expect(submit(id, 'en')).resolves.toBeTruthy()
  })

  it('gates a resubmit after a withdraw', async () => {
    const id = await draftCourse({ en: { title: 'Withdrawn', description: 'About' } })
    await submit(id, 'en')
    expect(
      await ownerMove(payload, fellow, { collection: 'courses', id }, { move: 'withdraw' }),
    ).toEqual({
      ok: true,
    })
    await payload.delete({
      collection: 'sessions',
      where: { course: { equals: id } },
      overrideAccess: true,
    })
    expect(await refusedPaths(submit(id, 'en'))).toEqual(['syllabus'])
  })
})

const descriptionField = () =>
  payload.collections.courses.config.flattenedFields.find(
    (field): field is RichTextField => field.type === 'richText' && field.name === 'description',
  )!

const checkDescription = async (
  id: number,
  user: User,
  {
    event = 'onChange',
    written = false,
  }: { event?: 'onChange' | 'submit'; written?: boolean } = {},
) => {
  const field = descriptionField()
  const req = await createLocalReq({ user, locale: 'en' }, payload)
  const data = await payload.findByID({ collection: 'courses', id, depth: 0, draft: true, req })
  // WARNING: a save passes no field props to the check (Payload's beforeChange); the form does.
  return field.validate!(written ? data.description : undefined, {
    ...(event === 'onChange' ? field : {}),
    id,
    data,
    siblingData: data,
    event,
    operation: 'update',
    req,
    preferences: { fields: {} },
  } as never)
}

describe('course-proposal: the description check after a refused submit', () => {
  it("names the missing description while the form checks a fellow's draft", async () => {
    const id = await draftCourse({ en: { title: 'No description yet' } })
    expect(await checkDescription(id, fellow)).toBe(
      'Add a description in the language of the title.',
    )
  })

  it('passes once the description is written', async () => {
    const id = await draftCourse({ en: { title: 'Described', description: 'About' } })
    expect(await checkDescription(id, fellow, { written: true })).toBe(true)
  })

  it('leaves a save to the submit gate', async () => {
    const id = await draftCourse({ en: { title: 'Saved' } })
    expect(await checkDescription(id, fellow, { event: 'submit' })).toBe(true)
  })

  it("does not check an admin's form", async () => {
    const id = await draftCourse({ en: { title: 'Admin form' } })
    expect(await checkDescription(id, admin)).toBe(true)
  })

  it('does not check a live course', async () => {
    const id = await draftCourse({ en: { title: 'Live', description: 'About' } })
    await payload.update({
      collection: 'courses',
      id,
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
      id,
      data: { description: null },
      draft: true,
      locale: 'en',
      ...as(fellow),
    })
    expect(await checkDescription(id, fellow)).toBe(true)
  })
})

const sessionGapOf = async (id: number, user: User) =>
  submitGapOf('syllabus', id, {}, await createLocalReq({ user, locale: 'en' }, payload))

describe('course-proposal: the Sessions message after a refused submit', () => {
  it("names the missing session of a fellow's draft", async () => {
    const id = await draftCourse({ en: { title: 'No session', description: 'About' }, sessions: 0 })
    expect(await sessionGapOf(id, fellow)).toBe('Add at least one session.')
  })

  it('is empty once the course has a session', async () => {
    const id = await draftCourse({ en: { title: 'One session', description: 'About' } })
    expect(await sessionGapOf(id, fellow)).toBeNull()
  })

  it("is empty for an admin's form", async () => {
    const id = await draftCourse({ en: { title: 'Admin', description: 'About' }, sessions: 0 })
    expect(await sessionGapOf(id, admin)).toBeNull()
  })
})
