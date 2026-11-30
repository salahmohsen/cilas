import { describe, expect, it } from 'vitest'

import { recordIdOf } from './record-id'

describe('recordIdOf', () => {
  it.each([
    ['1', 1],
    ['42', 42],
    ['2147483647', 2147483647],
  ])('reads %j', (raw, id) => {
    expect(recordIdOf(raw)).toBe(id)
  })

  it.each(['0', '-3', '01', '1.5', 'abc', '', '2147483648', '9999999999', '999999999999999'])(
    'gives null for %j',
    (raw) => {
      expect(recordIdOf(raw)).toBeNull()
    },
  )
})
