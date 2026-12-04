import { createLocalReq, type TypedUser } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import type { ApplicantComment } from '@/payload-types'
import { updateNotes } from '@/portal/one-inbox/payload-source'

import { applicationFixture, removeApplicationFixture } from '../../../testing/application.fixture'
import { discussionEndpoint } from './discussion'

let f: Awaited<ReturnType<typeof applicationFixture>>
const accounts = {} as Record<'admin' | 'fellow' | 'other' | 'member', TypedUser>
const people: number[] = []
let single: number
let mixed: number

const person = async (name: string) => {
  const { id } = await f.payload.create({
    collection: 'people',
    data: { name, slug: `${name.toLowerCase().replaceAll(' ', '-')}-${f.suffix}` },
  })
  people.push(id)
  return id
}

const account = async (key: keyof typeof accounts, roles: string[], linked?: number) => {
  const user = await f.payload.create({
    collection: 'users',
    data: {
      email: `comments-${key}-${f.suffix}@cilas.test`,
      password: crypto.randomUUID(),
      roles,
      ...(linked ? { person: linked } : {}),
    } as never,
  })
  accounts[key] = { ...user, collection: 'users' } as TypedUser
}

const apply = async (courses: number[]) =>
  (
    await f.payload.create({
      collection: 'form-submissions',
      data: {
        form: f.form.id,
        target: { relationTo: 'cycles', value: f.cycle.id },
        submissionData: [
          { field: 'name', value: 'Discussed Applicant' },
          { field: 'email', value: 'discussed@cilas.test' },
          { field: 'shared', value: 'Shared reply' },
        ],
        choices: courses.map((course) => ({
          course,
          amount: 350,
          answers: [{ name: 'reason', value: 'To discuss' }],
        })),
      },
    })
  ).id

beforeAll(async () => {
  f = await applicationFixture()
  const teacher = await person('Comments teacher')
  const stranger = await person('Comments stranger')
  await f.payload.update({
    collection: 'courses',
    id: f.courses[0].id,
    data: { fellows: [teacher] },
  })
  await f.payload.update({
    collection: 'courses',
    id: f.courses[1].id,
    data: { fellows: [stranger] },
  })
  await account('admin', ['admin'])
  await account('fellow', ['fellow'], teacher)
  await account('other', ['fellow'], stranger)
  await account('member', ['member'])
  single = await apply([f.courses[0].id])
  mixed = await apply([f.courses[0].id, f.courses[1].id])
})

afterAll(async () => {
  if (!f) return
  for (const user of Object.values(accounts))
    await f.payload.delete({ collection: 'users', id: user.id })
  for (const course of f.courses)
    await f.payload.update({ collection: 'courses', id: course.id, data: { fellows: [] } })
  for (const id of people) await f.payload.delete({ collection: 'people', id })
  await removeApplicationFixture(f)
})

const as = (user: TypedUser | null) => ({ overrideAccess: false, user, depth: 0 })

const write = (user: TypedUser | null, application: number, data: object = {}) =>
  f.payload.create({
    collection: 'applicant-comments',
    data: { application, body: 'A comment', ...data } as never,
    ...as(user),
  }) as Promise<ApplicantComment>

const read = async (user: TypedUser | null, application: number) =>
  (
    await f.payload.find({
      collection: 'applicant-comments',
      where: { application: { equals: application } },
      ...as(user),
    })
  ).docs.map((doc) => doc.id)

const thread = async (user: TypedUser, application: number) => {
  const req = await createLocalReq({ user }, f.payload)
  Object.assign(req, { searchParams: new URLSearchParams({ application: String(application) }) })
  return discussionEndpoint(req)
}

describe('applicant comments: who may', () => {
  it('lets an admin and a Fellow of a chosen course write and read', async () => {
    const byAdmin = await write(accounts.admin, single)
    const byFellow = await write(accounts.fellow, single)
    expect(byAdmin.author).toBe(accounts.admin.id)
    expect(byFellow.author).toBe(accounts.fellow.id)
    for (const user of [accounts.admin, accounts.fellow])
      expect(await read(user, single)).toEqual(expect.arrayContaining([byAdmin.id, byFellow.id]))
    const theirs = await write(accounts.other, mixed)
    expect(await read(accounts.fellow, mixed)).toContain(theirs.id)
  })

  it('refuses a Fellow of another course, a member and a visitor', async () => {
    for (const user of [accounts.other, accounts.member, null]) {
      await expect(write(user, single)).rejects.toThrow()
      await expect(read(user, single).catch(() => [])).resolves.toEqual([])
    }
    expect((await thread(accounts.other, single)).status).toBe(404)
    expect((await thread(accounts.member, single)).status).toBe(404)
  })

  it('names the people of a thread without an email address', async () => {
    const response = await thread(accounts.fellow, single)
    expect(response.status).toBe(200)
    expect(await response.text()).not.toContain('@cilas.test')
  })

  it('keeps edit and delete to the author, and a comment on its application', async () => {
    const mine = await write(accounts.fellow, single)
    await expect(
      f.payload.update({
        collection: 'applicant-comments',
        id: mine.id,
        data: { body: 'Changed' },
        ...as(accounts.admin),
      }),
    ).rejects.toThrow()
    await expect(
      f.payload.delete({ collection: 'applicant-comments', id: mine.id, ...as(accounts.admin) }),
    ).rejects.toThrow()
    const changed = (await f.payload.update({
      collection: 'applicant-comments',
      id: mine.id,
      data: { body: 'Changed', application: mixed, author: accounts.admin.id },
      ...as(accounts.fellow),
    })) as ApplicantComment
    expect(changed).toMatchObject({
      body: 'Changed',
      application: single,
      author: accounts.fellow.id,
    })
    expect(changed.edited_at).toBeTruthy()
    await f.payload.delete({
      collection: 'applicant-comments',
      id: mine.id,
      ...as(accounts.fellow),
    })
    expect(await read(accounts.admin, single)).not.toContain(mine.id)
  })

  it('puts a mention in the Inbox of those who may read, and drops the others', async () => {
    const choice = `course:${f.courses[0].id}`
    const comment = await write(accounts.admin, single, {
      choice,
      mentions: [accounts.fellow.id, accounts.other.id, accounts.member.id],
    })
    expect(comment.mentions).toEqual([accounts.fellow.id])
    const link = `/tower/applicants?${new URLSearchParams({ application: String(single), choice })}`
    const inbox = async (user: TypedUser) =>
      (await updateNotes(f.payload, user as never, [])).filter((note) => note.link === link)
    expect(await inbox(accounts.fellow)).toMatchObject([{ kind: 'mention' }])
    expect(await inbox(accounts.other)).toEqual([])
    expect(await inbox(accounts.member)).toEqual([])
  })
})
