import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { mySpaces } from '@/lib/spaces-data'
import config from '@/payload.config'
import type { User } from '@/payload-types'

import { runInRequest } from '../../../testing/next-request.test-utils'
import { createTracker } from '../../../testing/payload.fixture'
import { holdSpacesMode, portalWorld } from '../../../testing/portal.fixture'
import { spaceMenuFacts } from './space-menu-facts'

let payload: Payload
const { track, cleanup } = createTracker()
let world: Awaited<ReturnType<typeof portalWorld>>
let spaces: Awaited<ReturnType<typeof holdSpacesMode>> | undefined

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  spaces = await holdSpacesMode(payload)
  await spaces.set('on')
  world = await portalWorld(payload, track)
})

afterAll(async () => {
  try {
    await cleanup(payload)
  } finally {
    await spaces?.release()
    await payload.destroy()
  }
})

const menusFor = async (role: 'admin' | 'fellow' | 'student') => {
  const user = (await payload.findByID({
    collection: 'users',
    id: world.accounts[role].id,
    depth: 0,
    overrideAccess: true,
  })) as User
  const { result } = await runInRequest(async () => {
    const mine = await mySpaces(payload, user, 'en')
    return { mine, menus: await spaceMenuFacts(payload, user, mine, 'en') }
  })
  const community = result.mine.communities.find(
    ({ space }) => result.menus.has(space.id) && space.kind === 'community',
  )!
  return {
    course: result.menus.get(world.course.space)!,
    community: result.menus.get(community.space.id)!,
  }
}

describe('spaceMenuFacts', () => {
  it.each([
    ['student', false],
    ['fellow', true],
    ['admin', true],
  ] as const)('says whether a %s moderates the course space', async (role, moderator) => {
    const { course } = await menusFor(role)
    expect(course.moderator).toBe(moderator)
    expect(course.coursePage).toMatch(/^\/en\/study\/./)
    expect(course.studyPath).toBe(course.coursePage)
  })

  it('gives a space with no course no course page and no partners', async () => {
    const { community } = await menusFor('student')
    expect(community).toEqual({ moderator: false, coursePage: null, studyPath: null })
  })
})
