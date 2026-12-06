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
  it('is done when the member picked a daily or off digest', () => {
    expect(digestStepDone('daily')).toBe(true)
    expect(digestStepDone('off')).toBe(true)
  })

  it('is open for the default weekly digest, which a row holds without a choice', () => {
    expect(digestStepDone('weekly')).toBe(false)
  })

  it('is open for a new member with no row', () => {
    expect(digestStepDone(null)).toBe(false)
  })

  it('is done once the member chose weekly, as the saved tick shows', () => {
    expect(digestStepDone('weekly', true)).toBe(true)
  })
})
