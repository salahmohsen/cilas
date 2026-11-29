import { describe, expect, it } from 'vitest'

import config from '@/payload.config'

const sidebar = async () => (await config).collections

describe('the admin sidebar', () => {
  it('lists Sessions in the Courses group, right after Courses', async () => {
    const collections = await sidebar()
    const slugs = collections.map(({ slug }) => slug as string)
    const courses = collections[slugs.indexOf('courses')]!
    const sessions = collections[slugs.indexOf('sessions')]!
    expect(sessions.admin.group).toBe(courses.admin.group)
    expect(sessions.admin.group).toBeTruthy()
    expect(slugs.indexOf('sessions')).toBe(slugs.indexOf('courses') + 1)
  })

  it.each([
    [['admin'], false],
    [['fellow', 'member'], true],
    [['member'], true],
  ])('hides Sessions from an account with the roles %j: %s', async (roles, hidden) => {
    const sessions = (await sidebar()).find(({ slug }) => slug === 'sessions')!
    const rule = sessions.admin.hidden as unknown as (args: {
      user: { roles: string[] }
    }) => boolean
    expect(rule({ user: { roles } })).toBe(hidden)
  })
})
