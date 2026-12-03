import { describe, expect, it } from 'vitest'

import { reviewerRoleOf } from './reviewer-role'

describe('the role a reviewer row names', () => {
  it.each([
    [['member', 'fellow', 'super_admin'], 'admin'],
    [['admin'], 'admin'],
    [['non_degree_seeking', 'fellow'], 'fellow'],
    [['member', 'non_degree_seeking'], 'student'],
    [['member'], 'member'],
    [[], null],
  ] as const)('reads %j as %s', (roles, role) => {
    expect(reviewerRoleOf({ roles: [...roles] })).toBe(role)
  })
})
