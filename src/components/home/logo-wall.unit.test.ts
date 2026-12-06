import { describe, expect, it } from 'vitest'

import { logoWall } from './logo-wall'

const outlets = (count: number) =>
  Array.from({ length: count }, (_, i) => ({ name: `Outlet ${i}`, logo: `/media/logo-${i}.webp` }))

describe('logoWall', () => {
  it('keeps one outlet per logo, the newest name first', () => {
    const { unique } = logoWall([
      { name: 'Mada Masr', logo: '/media/mada.webp' },
      { name: 'Re-assembling the social', logo: '/media/MADA.webp?v=2' },
      { name: 'No logo' },
    ])
    expect(unique.map((o) => o.name)).toEqual(['Mada Masr', 'No logo'])
  })

  for (const count of [5, 6, 7, 8, 10, 11, 12, 20, 30])
    it(`never repeats a logo within a cell's round (${count} outlets)`, () => {
      const { cells, cycle } = logoWall(outlets(count))
      expect(cycle).toBe(20)
      expect(cells).toHaveLength(6)
      for (const slots of cells) expect(new Set(slots).size).toBe(slots.length)
    })

  for (const count of [6, 10, 12, 30])
    it(`shows six different logos at any moment (${count} outlets)`, () => {
      const { cells } = logoWall(outlets(count))
      for (let k = 0; k < 5; k++) expect(new Set(cells.map((slots) => slots[k])).size).toBe(6)
    })

  it('stands still with fewer than five outlets', () => {
    const { cells, cycle } = logoWall(outlets(3))
    expect(cycle).toBe(0)
    expect(cells).toEqual(outlets(3).map((o) => [o]))
  })
})
