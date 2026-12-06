import { describe, expect, it } from 'vitest'

import { digestStepDone, profileStepDone } from './onboarding-steps'

describe('profile step', () => {
  it('is done for a member with a name and an uploaded photo', () => {
    expect(profileStepDone({ name: 'Mona Adel', photo: '/media/mona.jpg' })).toBe(true)
  })

  it('is open for a member with a name and no photo', () => {
    expect(profileStepDone({ name: 'Mona Adel', photo: null })).toBe(false)
  })

  it('is open for a photo and a blank name', () => {
    expect(profileStepDone({ name: '  ', photo: '/media/mona.jpg' })).toBe(false)
  })

  it('is open for a new member and for an account with no person', () => {
    expect(profileStepDone({ name: 'new member', photo: null })).toBe(false)
    expect(profileStepDone(null)).toBe(false)
  })

  it('stays done once the member has ticked it', () => {
    expect(profileStepDone({ name: 'Mona Adel', photo: null }, true)).toBe(true)
  })
})

describe('digest step', () => {
  const row = (digest: 'daily' | 'weekly' | 'off' | null, saved = false) => ({ digest, saved })

  it('is done when the member picked a daily or off digest', () => {
    expect(digestStepDone(row('daily'))).toBe(true)
    expect(digestStepDone(row('off'))).toBe(true)
  })

  it('is done for a weekly digest the member saved', () => {
    expect(digestStepDone(row('weekly', true))).toBe(true)
  })

  it('is open for a weekly row nobody saved, which the digest sender can make', () => {
    expect(digestStepDone(row('weekly'))).toBe(false)
  })

  it('is open for a new member with no row', () => {
    expect(digestStepDone(row(null))).toBe(false)
  })

  it('stays done once the member has ticked it', () => {
    expect(digestStepDone(row('weekly'), true)).toBe(true)
  })
})
