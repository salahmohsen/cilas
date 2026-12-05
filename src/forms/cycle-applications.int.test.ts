import { http, HttpResponse } from 'msw'
import { createLocalReq, getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { commitCourseDecision } from '@/forms/application-decision'
import { submitWithFiles } from '@/forms/submit-with-files'
import { openCoursesInCycle } from '@/forms/open-courses'
import { relId } from '@/lib/relation'
import { TURNSTILE_HEADER, TURNSTILE_VERIFIED } from '@/lib/turnstile'
import config from '@/payload.config'
import type { Course, Cycle, Form, FormSubmission, User } from '@/payload-types'
import { localServices } from '../../testing/local-services.test-utils'
import { mockNetwork } from '../../testing/msw-node.test-utils'
import { createTracker, holdInvitationBudget, uniq, uniqEmail } from '../../testing/payload.fixture'
import { resendInbox } from '../../testing/resend.test-utils'

mockNetwork(
  http.post('https://challenges.cloudflare.com/turnstile/v0/siteverify', () =>
    HttpResponse.json({ success: true }),
  ),
  resendInbox().handler,
  ...localServices,
)

const { track, cleanup } = createTracker()
let payload: Payload
let admin: User
let form: Form
let cycle: Cycle
let writing: Course
let film: Course
let own: Course
const email = uniqEmail('cycle-applicant')

const identity = (address = email) => [
  { field: 'name', value: 'Cycle Applicant' },
  { field: 'email', value: address },
]
const choices = () =>
  [
    {
      course: writing.id,
      amount: 100,
      decision: 'accepted',
      answers: [{ name: 'reason', label: 'Untrusted', value: 'To write' }],
    },
    { course: film.id, amount: 100, answers: [] },
  ] satisfies NonNullable<FormSubmission['choices']>
const request = async (user?: User) => {
  const req = await createLocalReq({ user }, payload)
  req.payloadAPI = 'REST'
  req.context[TURNSTILE_VERIFIED] = true
  req.headers.set(TURNSTILE_HEADER, 'probe-token')
  return req
}
const submit = async (data: Partial<FormSubmission> = {}) =>
  track(
    'form-submissions',
    await payload.create({
      collection: 'form-submissions',
      data: {
        form: form.id,
        target: { relationTo: 'cycles', value: cycle.id },
        choices: choices(),
        submissionData: identity(),
        ...data,
      },
      req: await request(),
      overrideAccess: false,
      depth: 0,
    }),
  )
const call = async (path: string, routeParams: Record<string, string>, user: User | null) => {
  const endpoints = payload.collections['form-submissions'].config.endpoints
  const endpoint = endpoints && endpoints.find((e) => e.path === path)
  const req = await createLocalReq({ user: user ?? undefined }, payload)
  req.routeParams = routeParams
  if (!endpoint) throw new Error(`Endpoint ${path} missing`)
  return endpoint.handler(req)
}
const post = (
  action: 'accept' | 'reject' | 'reopen' | 'resend',
  id: number,
  course: number,
  user: User | null = admin,
) => call(`/:id/courses/:course/${action}`, { id: String(id), course: String(course) }, user)
const decideProgramme = (action: 'accept' | 'reject' | 'reopen', id: number) =>
  call(`/:id/${action}`, { id: String(id) }, admin)
const accept = (id: number, course: number) => post('accept', id, course)
const trackApplicant = async (submission: FormSubmission) => {
  const decided = await payload.findByID({
    collection: 'form-submissions',
    id: submission.id,
    depth: 0,
  })
  const person = relId(decided.result?.person)!
  track('users', relId(decided.result?.user)!)
  track('people', person)
  const enrollments = await payload.find({
    collection: 'enrollments',
    where: { person: { equals: person } },
    depth: 0,
  })
  for (const enrollment of enrollments.docs) track('enrollments', enrollment)
  return { decided, person, enrollments: enrollments.docs }
}

let releaseBudget: (() => Promise<void>) | undefined

describe('cycle applications and approval', () => {
  beforeAll(async () => {
    releaseBudget = await holdInvitationBudget('shared')
    payload = await getPayload({ config })
    vi.spyOn(payload, 'sendEmail')
    admin = track(
      'users',
      await payload.create({
        collection: 'users',
        data: {
          email: uniqEmail('cycle-admin'),
          password: 'Test-password-123!',
          roles: ['admin'],
        },
      }),
    )
    form = track(
      'forms',
      await payload.create({
        collection: 'forms',
        data: {
          title: uniq('Cycle form'),
          confirmationType: 'redirect',
          redirect: { url: 'https://example.org/thanks' },
        },
      }),
    )
    const place = track(
      'places',
      await payload.create({
        collection: 'places',
        data: {
          name: uniq('Place'),
          slug: uniq('place'),
          city: uniq('City'),
        },
      }),
    )
    cycle = track(
      'cycles',
      await payload.create({
        collection: 'cycles',
        data: {
          season: 'fall',
          start_year: 2098,
          place: place.id,
          registration: { method: 'form', form: form.id },
          pricing: [
            {
              course_types: ['CORE'],
              pricing: { options: [{ amount: 100, default: true }, { amount: 200 }] },
            },
          ],
        },
      }),
    )
    const createCourse = async (title: string, data: Partial<Course> = {}) =>
      track(
        'courses',
        await payload.create({
          collection: 'courses',
          data: {
            title: uniq(title),
            slug: uniq(title.toLowerCase()),
            course_type: 'CORE',
            cycle: cycle.id,
            tier: 'public',
            _status: 'published',
            ...data,
          },
        }),
      )
    writing = await createCourse('Writing', {
      applicant_questions: [
        { blockType: 'text', name: 'reason', label: 'Why writing?', required: true },
      ],
    })
    film = await createCourse('Film')
    own = await createCourse('Own', {
      registration: { mode: 'own', method: 'form', form: form.id },
    })
  })
  afterAll(async () => {
    vi.restoreAllMocks()
    await payload.delete({ collection: 'form-submissions', where: { form: { equals: form.id } } })
    await cleanup(payload)
    await payload.destroy()
    await releaseBudget?.()
  })

  it('lists only eligible courses for the reader, including community for signed-in people', async () => {
    const community = track(
      'courses',
      await payload.create({
        collection: 'courses',
        data: {
          title: uniq('Community'),
          slug: uniq('community'),
          course_type: 'CORE',
          cycle: cycle.id,
          tier: 'community',
          _status: 'published',
        },
      }),
    )
    expect((await openCoursesInCycle(payload, cycle)).map((c) => c.id).sort()).toEqual(
      [writing.id, film.id].sort(),
    )
    expect((await openCoursesInCycle(payload, cycle, admin)).map((c) => c.id).sort()).toEqual(
      [writing.id, film.id, community.id].sort(),
    )
    await payload.update({
      collection: 'courses',
      id: community.id,
      data: { registration: { mode: 'follow_cycle', close_early: '2020-01-01' } },
    })
    expect(
      (await openCoursesInCycle(payload, cycle, admin)).some((c) => c.id === community.id),
    ).toBe(false)
  })

  it('refuses a course decision on a request that is not from an admin', async () => {
    const submission = await submit({ submissionData: identity(uniqEmail('refused')) })
    for (const user of [undefined, { ...admin, roles: ['fellow' as const] }])
      await expect(
        commitCourseDecision(await request(user), submission.id, writing.id, 'accepted'),
      ).rejects.toMatchObject({ status: 403 })
    const after = await payload.findByID({
      collection: 'form-submissions',
      id: submission.id,
      depth: 0,
    })
    expect(after.choices?.[0]?.decision).toBe('pending')
  })

  it('saves normalized choices and enrolls only the accepted course, once', async () => {
    const submission = await submit()
    expect(submission.choices).toMatchObject([
      { course: writing.id, decision: 'pending', answers: [{ label: 'Why writing?' }] },
      { course: film.id, decision: 'pending' },
    ])
    const notifications = await payload.find({
      collection: 'notifications',
      where: { link: { equals: `/tower/applicants?application=${submission.id}` } },
    })
    for (const notification of notifications.docs) track('notifications', notification)
    expect(
      notifications.docs.some(
        (n) => n.description?.includes(writing.title) && n.description.includes(film.title),
      ),
    ).toBe(true)
    vi.mocked(payload.sendEmail).mockClear()
    const response = await accept(submission.id, writing.id)
    expect(response && (await response.json())).toMatchObject({ ok: true, emailed: true })
    const result = await trackApplicant(submission)
    expect(result.decided.result?.enrollments).toEqual([result.enrollments[0].id])
    expect(result.decided.result?.enrollment_outcomes).toEqual([
      expect.objectContaining({ enrollment: result.enrollments[0].id, created: true }),
    ])
    expect(result.enrollments).toEqual([
      expect.objectContaining({
        course: writing.id,
        status: 'accepted',
        source: 'registration_form',
      }),
    ])
    expect(
      (await payload.findByID({ collection: 'users', id: relId(result.decided.result?.user)! }))
        .roles,
    ).toContain('non_degree_seeking')
    const mail = vi.mocked(payload.sendEmail).mock.calls.at(-1)![0]
    expect(mail.text).toContain(writing.title)
    expect(mail.text).not.toContain(film.title)
    const retry = await accept(submission.id, writing.id)
    expect(retry.status).toBe(200)
    expect(await retry.json()).toEqual({
      ok: true,
      emailed: null,
      decided: result.decided.choices![0]!.decided_at,
    })
    expect((await post('reject', submission.id, writing.id)).status).toBe(400)
    expect(
      (
        await payload.find({
          collection: 'enrollments',
          where: { person: { equals: result.person } },
        })
      ).totalDocs,
    ).toBe(1)
    expect(payload.sendEmail).toHaveBeenCalledTimes(1)

    const again = await submit({ submissionData: identity(email) })
    expect((await accept(again.id, writing.id))?.status).toBe(200)
    expect((await accept(again.id, film.id))?.status).toBe(200)
    const reused = await trackApplicant(again)
    expect(reused.enrollments.map((e) => e.course).sort()).toEqual([writing.id, film.id].sort())
    expect(reused.person).toBe(result.person)
    expect(reused.decided.choices?.map(({ decision }) => decision)).toEqual([
      'accepted',
      'accepted',
    ])
    expect(reused.decided.result?.enrollment_outcomes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          enrollment: reused.enrollments.find((e) => e.course === writing.id)!.id,
          created: false,
        }),
        expect.objectContaining({
          enrollment: reused.enrollments.find((e) => e.course === film.id)!.id,
          created: true,
        }),
      ]),
    )
    const bothMail = vi.mocked(payload.sendEmail).mock.calls.at(-1)![0]
    expect(bothMail.text).toContain(film.title)
  })

  it('refuses every course decision endpoint to a non-admin and changes nothing', async () => {
    const fellow: User = { ...admin, roles: ['fellow'] }
    const submission = await submit({ submissionData: identity(uniqEmail('forbidden')) })
    for (const action of ['accept', 'reject', 'reopen', 'resend'] as const)
      for (const user of [fellow, null])
        expect((await post(action, submission.id, writing.id, user)).status).toBe(403)
    const after = await payload.findByID({
      collection: 'form-submissions',
      id: submission.id,
      depth: 0,
    })
    expect(after.choices?.map(({ decision }) => decision)).toEqual(['pending', 'pending'])
  })

  const programmeApplication = async () => {
    const programme = track(
      'programmes',
      await payload.create({
        collection: 'programmes',
        data: {
          title: uniq('Decided programme'),
          slug: uniq('decided-programme'),
          kind: 'residency',
          registration: { method: 'form', form: form.id },
        },
      }),
    )
    return track(
      'form-submissions',
      await payload.create({
        collection: 'form-submissions',
        data: {
          form: form.id,
          target: { relationTo: 'programmes', value: programme.id },
          submissionData: identity(uniqEmail('programme-applicant')),
        },
        depth: 0,
      }),
    )
  }
  const unchanged = { ok: true, emailed: null, decided: null }

  it('accepts a programme application once and then refuses to reject or reopen it', async () => {
    const { id } = await programmeApplication()
    vi.mocked(payload.sendEmail).mockClear()
    expect(await (await decideProgramme('accept', id)).json()).toMatchObject({ emailed: true })
    const { decided } = await trackApplicant({ id } as FormSubmission)
    track('memberships', relId(decided.result?.membership)!)
    expect(await (await decideProgramme('accept', id)).json()).toEqual(unchanged)
    expect(payload.sendEmail).toHaveBeenCalledTimes(1)
    for (const action of ['reject', 'reopen'] as const)
      expect((await decideProgramme(action, id)).status).toBe(400)
  })

  it('rejects a programme application once, and accepts it only after a reopen', async () => {
    const { id } = await programmeApplication()
    vi.mocked(payload.sendEmail).mockClear()
    expect(await (await decideProgramme('reject', id)).json()).toMatchObject({ emailed: true })
    expect(await (await decideProgramme('reject', id)).json()).toEqual(unchanged)
    expect(payload.sendEmail).toHaveBeenCalledTimes(1)
    expect((await decideProgramme('accept', id)).status).toBe(400)
    expect((await decideProgramme('reopen', id)).status).toBe(200)
    const reopened = await payload.findByID({ collection: 'form-submissions', id, depth: 0 })
    expect(reopened.status).toBe('new')
  })

  it('refuses invalid choices through the create hook', async () => {
    await expect(submit({ choices: [{ course: own.id, amount: 100 }] })).rejects.toThrow(
      /no longer open/,
    )
    await expect(submit({ choices: [choices()[0], choices()[0]] })).rejects.toThrow(/only once/)
    await expect(submit({ choices: [{ ...choices()[0], answers: [] }] })).rejects.toThrow(
      /Why writing/,
    )
    await expect(submit({ choices: [{ ...choices()[0], amount: 123 }] })).rejects.toThrow(
      /contribution amounts/,
    )
    await expect(submit({ choices: [] })).rejects.toThrow(/at least one/)
    await expect(
      submit({ target: { relationTo: 'courses', value: writing.id }, choices: [] }),
    ).rejects.toThrow(/no longer open/)
  })

  it('refuses a course target without a choice, including local creates', async () => {
    await expect(
      payload.create({
        collection: 'form-submissions',
        data: {
          form: form.id,
          target: { relationTo: 'courses', value: writing.id },
          submissionData: identity(),
          choices: [],
        },
      }),
    ).rejects.toThrow(`Choose only ${writing.title} on this application.`)
  })

  it('validates cycle choices in multipart submissions too', async () => {
    const data = new FormData()
    data.set(
      'payload',
      JSON.stringify({
        form: form.id,
        target: { relationTo: 'cycles', value: cycle.id },
        submissionData: identity(uniqEmail('multipart')),
        choices: choices(),
      }),
    )
    const req = await request()
    Object.assign(req, { formData: async () => data })
    const response = await submitWithFiles(req)
    expect(response.status).toBe(201)
    const saved = await payload.find({
      collection: 'form-submissions',
      where: { 'submissionData.value': { equals: uniqEmail('multipart') } },
      depth: 0,
    })
    expect(saved.docs[0].choices?.[0]).toMatchObject({
      course: writing.id,
      decision: 'pending',
      answers: [{ label: 'Why writing?' }],
    })
    data.set(
      'payload',
      JSON.stringify({
        form: form.id,
        target: { relationTo: 'cycles', value: cycle.id },
        submissionData: identity(),
        choices: [{ course: own.id }],
      }),
    )
    const bad = await submitWithFiles(req)
    expect(bad.status).toBe(400)
    expect(await bad.json()).toHaveProperty(
      'error',
      `${own.title} is no longer open for applications.`,
    )
    for (const course of ['bad-id', -1, null, 999999999]) {
      data.set(
        'payload',
        JSON.stringify({
          form: form.id,
          submissionData: identity(),
          target: { relationTo: 'cycles', value: cycle.id },
          choices: [{ course }],
        }),
      )
      const invalid = await submitWithFiles(req)
      expect(invalid.status).toBe(400)
      expect(await invalid.json()).toEqual({
        error:
          course === 999999999
            ? 'One of your chosen courses is no longer available. Choose courses again.'
            : 'Choose a valid course and try submitting again.',
      })
    }
  })
})
