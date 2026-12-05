import { createLocalReq, handleEndpoints, type TypedUser } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import type { ApplicantComment } from '@/payload-types'
import { updateNotes } from '@/portal/one-inbox/payload-source'

import { applicationFixture, removeApplicationFixture } from '../../../testing/application.fixture'
import { removeComment } from '@/collections/ApplicantComments'

import { type Discussion, discussionEndpoint } from './discussion'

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

const choiceOf = (course: 0 | 1) => `course:${f.courses[course].id}`

const write = (user: TypedUser | null, application: number, data: object = {}) =>
  f.payload.create({
    collection: 'applicant-comments',
    data: { application, choice: choiceOf(0), body: 'A comment', ...data } as never,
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

const thread = async (user: TypedUser, application: number, choice = choiceOf(0)) => {
  const req = await createLocalReq({ user }, f.payload)
  Object.assign(req, {
    searchParams: new URLSearchParams({ application: String(application), choice }),
  })
  return discussionEndpoint(req)
}

const remove = async (user: TypedUser, id: number) => {
  const req = await createLocalReq({ user }, f.payload)
  Object.assign(req, { routeParams: { id: String(id) } })
  return removeComment(req)
}

const mentionable = async (user: TypedUser, application: number, choice: string) => {
  const { people } = (await (await thread(user, application, choice)).json()) as Discussion
  return people.filter((one) => one.mentionable).map((one) => one.id)
}

describe('applicant comments: who may', () => {
  it('lets an admin and a Fellow of a chosen course write and read', async () => {
    const byAdmin = await write(accounts.admin, single)
    const byFellow = await write(accounts.fellow, single)
    expect(byAdmin.author).toBe(accounts.admin.id)
    expect(byFellow.author).toBe(accounts.fellow.id)
    for (const user of [accounts.admin, accounts.fellow])
      expect(await read(user, single)).toEqual(expect.arrayContaining([byAdmin.id, byFellow.id]))
  })

  it('keeps the thread of one course from the Fellows of another on the same application', async () => {
    const onA = await write(accounts.fellow, mixed)
    const onB = await write(accounts.other, mixed, { choice: choiceOf(1) })
    expect(await read(accounts.admin, mixed)).toEqual(expect.arrayContaining([onA.id, onB.id]))
    expect(await read(accounts.fellow, mixed)).toContain(onA.id)
    expect(await read(accounts.fellow, mixed)).not.toContain(onB.id)
    expect(await read(accounts.other, mixed)).not.toContain(onA.id)
    await expect(write(accounts.fellow, mixed, { choice: choiceOf(1) })).rejects.toThrow()
    expect((await thread(accounts.fellow, mixed, choiceOf(1))).status).toBe(404)
    await expect(write(accounts.fellow, mixed, { parent: onB.id })).rejects.toThrow()
  })

  it('shows one choice per thread, and offers only that course’s Fellows', async () => {
    const onB = await write(accounts.admin, mixed, { choice: choiceOf(1) })
    const onA = (await (await thread(accounts.admin, mixed)).json()) as Discussion
    expect(onA.comments.map((one) => one.id)).not.toContain(onB.id)
    const offeredOnA = await mentionable(accounts.fellow, mixed, choiceOf(0))
    expect(offeredOnA).toEqual(expect.arrayContaining([accounts.admin.id, accounts.fellow.id]))
    expect(offeredOnA).not.toContain(accounts.other.id)
    const offeredOnB = await mentionable(accounts.admin, mixed, choiceOf(1))
    expect(offeredOnB).toContain(accounts.other.id)
    expect(offeredOnB).not.toContain(accounts.fellow.id)
  })

  it('refuses a choice the application does not name, even for an admin', async () => {
    for (const choice of [choiceOf(1), 'programme:1', null, undefined]) {
      await expect(write(accounts.admin, single, { choice })).rejects.toThrow()
    }
    expect((await thread(accounts.admin, single, choiceOf(1))).status).toBe(404)
  })

  it('keeps the replies of a deleted comment, and none of what it said', async () => {
    const parent = await write(accounts.fellow, single, {
      body: 'Private words',
      mentions: [accounts.admin.id],
    })
    const reply = await write(accounts.admin, single, { parent: parent.id, body: 'My answer' })
    await remove(accounts.fellow, parent.id)
    const found = await f.payload.findByID({
      collection: 'applicant-comments',
      id: parent.id,
      ...as(accounts.admin),
    })
    expect(found).toMatchObject({ body: null, author: null, mentions: [], edited_at: null })
    expect(found.deleted_at).toBeTruthy()
    const response = await thread(accounts.admin, single)
    const text = await response.text()
    expect(text).not.toContain('Private words')
    const shown = (JSON.parse(text) as Discussion).comments
    expect(shown.find((one) => one.id === parent.id)).toMatchObject({
      deleted: true,
      author: null,
      body: '',
    })
    expect(shown.find((one) => one.id === reply.id)).toMatchObject({
      parent: parent.id,
      body: 'My answer',
    })
    await expect(write(accounts.admin, single, { parent: parent.id })).rejects.toThrow()
    await expect(remove(accounts.fellow, parent.id)).rejects.toThrow()
    await remove(accounts.admin, reply.id)
    const left = await read(accounts.admin, single)
    expect(left).not.toContain(reply.id)
    expect(left).not.toContain(parent.id)
  })

  it('removes a comment without replies, and refuses a reply to it', async () => {
    const alone = await write(accounts.fellow, single)
    await remove(accounts.fellow, alone.id)
    expect(await read(accounts.admin, single)).not.toContain(alone.id)
    await expect(write(accounts.admin, single, { parent: alone.id })).rejects.toThrow()
  })

  it('lets nobody delete the comment of another, with or without replies', async () => {
    const parent = await write(accounts.fellow, single)
    const reply = await write(accounts.fellow, single, { parent: parent.id })
    for (const user of [accounts.admin, accounts.other])
      for (const id of [parent.id, reply.id]) await expect(remove(user, id)).rejects.toThrow()
    await expect(
      f.payload.delete({ collection: 'applicant-comments', id: parent.id, ...as(accounts.fellow) }),
    ).rejects.toThrow()
    expect(await read(accounts.admin, single)).toEqual(
      expect.arrayContaining([parent.id, reply.id]),
    )
  })

  it('answers on the removal route over HTTP', async () => {
    const response = await handleEndpoints({
      config: f.payload.config,
      request: new Request('http://localhost/api/applicant-comments/1/remove', { method: 'POST' }),
    })
    expect(response.status).toBe(401)
  })

  it('takes no deleted date from a client', async () => {
    const deleted_at = new Date().toISOString()
    const mine = await write(accounts.fellow, single, { deleted_at })
    expect(mine.deleted_at).toBeFalsy()
    const edited = (await f.payload.update({
      collection: 'applicant-comments',
      id: mine.id,
      data: { deleted_at },
      ...as(accounts.fellow),
    })) as ApplicantComment
    expect(edited.deleted_at).toBeFalsy()
    await expect(
      f.payload.update({
        collection: 'applicant-comments',
        id: mine.id,
        data: { body: '' },
        ...as(accounts.fellow),
      }),
    ).rejects.toThrow()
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
      data: {
        body: 'Changed',
        application: mixed,
        choice: choiceOf(1),
        author: accounts.admin.id,
      },
      ...as(accounts.fellow),
    })) as ApplicantComment
    expect(changed).toMatchObject({
      body: 'Changed',
      application: single,
      choice: choiceOf(0),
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
    const choice = choiceOf(0)
    const comment = await write(accounts.admin, mixed, {
      mentions: [accounts.fellow.id, accounts.other.id, accounts.member.id],
    })
    expect(comment.mentions).toEqual([accounts.fellow.id])
    const link = `/tower/applicants?${new URLSearchParams({ application: String(mixed), choice })}`
    const inbox = async (user: TypedUser) =>
      (await updateNotes(f.payload, user as never, [])).filter((note) => note.link === link)
    expect(await inbox(accounts.fellow)).toMatchObject([{ kind: 'mention' }])
    expect(await inbox(accounts.other)).toEqual([])
    expect(await inbox(accounts.member)).toEqual([])
  })
})

describe('applicant comments: mention notes', () => {
  const mentionNotes = async (user: TypedUser, application: number) => {
    const link = `/tower/applicants?${new URLSearchParams({ application: String(application), choice: choiceOf(0) })}`
    return (await updateNotes(f.payload, user as never, [])).filter(
      (note) => note.kind === 'mention' && note.link === link,
    )
  }
  const deleteComment = (id: number) =>
    f.payload.delete({ collection: 'applicant-comments', id, ...as(accounts.admin) })

  it('removes the note with the last live comment that mentions the account', async () => {
    const application = await apply([f.courses[0].id])
    const first = await write(accounts.admin, application, { mentions: [accounts.fellow.id] })
    const second = await write(accounts.admin, application, { mentions: [accounts.fellow.id] })
    expect(await mentionNotes(accounts.fellow, application)).not.toEqual([])
    await deleteComment(first.id)
    expect(await mentionNotes(accounts.fellow, application)).not.toEqual([])
    await deleteComment(second.id)
    expect(await mentionNotes(accounts.fellow, application)).toEqual([])
  })

  it('removes the note when a comment with replies is emptied', async () => {
    const application = await apply([f.courses[0].id])
    const parent = await write(accounts.admin, application, { mentions: [accounts.fellow.id] })
    await write(accounts.fellow, application, { parent: parent.id })
    await remove(accounts.admin, parent.id)
    expect(await mentionNotes(accounts.fellow, application)).toEqual([])
  })

  it('removes the note when an edit drops the mention', async () => {
    const application = await apply([f.courses[0].id])
    const comment = await write(accounts.admin, application, { mentions: [accounts.fellow.id] })
    await f.payload.update({
      collection: 'applicant-comments',
      id: comment.id,
      data: { mentions: [] },
      ...as(accounts.admin),
    })
    expect(await mentionNotes(accounts.fellow, application)).toEqual([])
  })
})
