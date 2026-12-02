import { describe, expect, it } from 'vitest'

import { adminOrOwnerField, adminOrOwnerFieldAdminFilters } from '@/access'

const rule = adminOrOwnerField('authors')
const as = (user: unknown, doc?: unknown) => rule({ req: { user }, doc } as never)

const admin = { id: 1, roles: ['admin'] }
const student = { id: 2, roles: ['member'], person: 7 }
const unlinked = { id: 3, roles: ['member'] }

describe('adminOrOwnerField', () => {
  it('shows an admin the field, with or without a document', async () => {
    expect(await as(admin, { authors: [] })).toBe(true)
    expect(await as(admin)).toBe(true)
  })

  it('hides it from a signed-out reader and an account with no person', async () => {
    expect(await as(null, { authors: [7] })).toBe(false)
    expect(await as(unlinked, { authors: [7] })).toBe(false)
    expect(await as(unlinked)).toBe(false)
  })

  it('shows an owner their document, as ids or as loaded people', async () => {
    expect(await as(student, { authors: [4, 7] })).toBe(true)
    expect(await as(student, { authors: [{ id: 7 }] })).toBe(true)
  })

  it('hides it from an account that is not in the owner list', async () => {
    expect(await as(student, { authors: [4] })).toBe(false)
    expect(await as(student, { authors: [] })).toBe(false)
    expect(await as(student, {})).toBe(false)
  })

  it('answers a where or sort check, which has no document, for an account with a person', async () => {
    expect(await as(student)).toBe(true)
  })

  it('names itself after its owner field, so the access audit tells the three apart', () => {
    expect(rule.name).toBe('adminOrOwnerField(authors)')
    expect(adminOrOwnerField('fellows').name).toBe('adminOrOwnerField(fellows)')
  })

  it('lets only an admin filter or sort on the note and the request', async () => {
    const strict = adminOrOwnerFieldAdminFilters('authors')
    const asStrict = (user: unknown, doc?: unknown) => strict({ req: { user }, doc } as never)
    expect(await asStrict(admin)).toBe(true)
    expect(await asStrict(student)).toBe(false)
    expect(await asStrict(student, { authors: [7] })).toBe(true)
    expect(await asStrict(student, { authors: [4] })).toBe(false)
    expect(await asStrict(null, { authors: [7] })).toBe(false)
    expect(strict.name).toBe('adminOrOwnerFieldAdminFilters(authors)')
  })
})
