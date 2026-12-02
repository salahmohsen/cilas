import { describe, expect, it } from 'vitest'

import type { User } from '@/payload-types'

import { navigationOutcome } from '../../../testing/redirect.test-utils'
import { mayPreviewInboxNext, requireInboxNextPreview } from './preview-gate'
import { previewParams } from './preview-params'

const reader = (...roles: User['roles']) => ({ id: 1, collection: 'users', roles }) as User

const open = (user: User | null, flag: string | undefined) =>
  navigationOutcome(async () => {
    requireInboxNextPreview(user, flag)
    return 'open'
  })

describe('the Inbox preview route', () => {
  it.each([undefined, '', '0', 'true', 'yes'])(
    'is not found, also for an admin, with the flag set to %j',
    async (flag) => {
      expect(await open(reader('admin'), flag)).toEqual({ notFound: true })
    },
  )

  it.each([
    ['a fellow', reader('fellow')],
    ['a member', reader('member')],
    ['an account with no role', reader()],
    ['a signed-out reader', null],
  ])('is not found for %s with the flag on', async (_label, user) => {
    expect(await open(user, '1')).toEqual({ notFound: true })
  })

  it.each(['admin', 'super_admin'] as const)(
    'opens for the role %s with the flag on',
    async (role) => {
      expect(mayPreviewInboxNext(reader(role), '1')).toBe(true)
      expect(await open(reader(role), '1')).toEqual({ returned: 'open' })
    },
  )
})

describe('previewParams', () => {
  it('is the admin side with all the sample data by default', () => {
    expect(previewParams({})).toEqual({ side: 'admin', scenario: 'normal', loading: false })
  })

  it('reads the side and the state from the address', () => {
    expect(previewParams({ as: 'owner', state: 'empty' })).toMatchObject({
      side: 'owner',
      scenario: 'empty',
    })
    expect(previewParams({ state: 'error' })).toMatchObject({ scenario: 'error' })
    expect(previewParams({ state: 'loading' })).toMatchObject({ loading: true })
    expect(previewParams({ state: 'anything', as: 'guest' })).toEqual(previewParams({}))
  })
})
