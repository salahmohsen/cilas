import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { loadSpacePanel } from '@/actions/load-space-panel'
import config from '@/payload.config'

import { runInRequest } from '../../testing/next-request.test-utils'
import { createTracker } from '../../testing/payload.fixture'
import { holdSpacesMode, portalWorld, type PortalAccount } from '../../testing/portal.fixture'
import { signedInHeaders } from '../../testing/reader.test-utils'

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

const readAs = async (account: PortalAccount | null, ...ask: Parameters<typeof loadSpacePanel>) => {
  const headers = account
    ? await signedInHeaders(payload, { email: account.email, password: account.password })
    : {}
  return (await runInRequest(() => loadSpacePanel(...ask), { headers })).result
}

const visitsOf = async (account: PortalAccount) =>
  (
    await payload.find({
      collection: 'space-visits',
      where: { account: { equals: account.id } },
      depth: 0,
      pagination: false,
      sort: 'id',
      overrideAccess: true,
    })
  ).docs.map(({ id, updatedAt }) => ({ id, updatedAt }))

const refused = { ok: false, error: 'refused' }

describe('loadSpacePanel', () => {
  it.each(['en', 'ar'] as const)(
    'gives a student the About of their course space (%s), and records no visit',
    async (locale) => {
      const { student } = world.accounts
      const before = await visitsOf(student)
      const result = await readAs(student, world.course.space, 'about', locale)
      expect(result).toMatchObject({
        ok: true,
        data: { panel: 'about', about: { custom: '' }, posting: 'open' },
      })
      if (!result.ok || result.data.panel !== 'about') throw new Error('no About')
      expect(result.data.notice.length).toBeGreaterThan(0)
      expect(await visitsOf(student)).toEqual(before)
    },
  )

  it.each(['participation', 'settings'] as const)('refuses a student the %s', async (panel) => {
    expect(await readAs(world.accounts.student, world.course.space, panel)).toEqual(refused)
  })

  it.each(['fellow', 'admin'] as const)(
    'gives a moderator (%s) the participation and the settings',
    async (role) => {
      const numbers = await readAs(world.accounts[role], world.course.space, 'participation')
      if (!numbers.ok || numbers.data.panel !== 'participation') throw new Error('no numbers')
      expect(numbers.data.numbers.rows.map((row) => row.personId)).toContain(
        world.accounts.student.person,
      )
      expect(await readAs(world.accounts[role], world.course.space, 'settings')).toMatchObject({
        ok: true,
        data: {
          panel: 'settings',
          settings: { space: world.course.space, posting: 'open', archived: false },
        },
      })
    },
  )

  it.each(['about', 'participation', 'settings'] as const)(
    'refuses a reader outside the course space its %s',
    async (panel) => {
      expect(await readAs(world.loners.student, world.course.space, panel)).toEqual(refused)
      expect(await readAs(world.loners.fellow, world.course.space, panel)).toEqual(refused)
    },
  )

  it('asks a reader who is signed out to sign in, and refuses a space that is not there', async () => {
    expect(await readAs(null, world.course.space, 'about')).toEqual({
      ok: false,
      error: 'unauthenticated',
    })
    expect(await readAs(world.accounts.admin, 2_000_000_000, 'about')).toEqual(refused)
  })

  it('refuses every panel while spaces are off', async () => {
    await spaces!.set('off')
    try {
      expect(await readAs(world.accounts.admin, world.course.space, 'about')).toEqual(refused)
    } finally {
      await spaces!.set('on')
    }
  })
})
