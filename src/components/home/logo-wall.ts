import type { PressOutlet } from '@/api/home.api'

/** The wall's columns at its widest, and how long each logo holds its cell. */
export const LOGO_CELLS = 6
export const LOGO_SLOT_SECONDS = 4
/** Logos each cell cycles through; the keyframes (`cilas-logo-cycle`) are timed for five. */
const SLOTS = 5

/** An outlet named twice (one name a piece's title) has one logo: the logo decides. */
const identity = (outlet: PressOutlet): string =>
  outlet.logo
    ? outlet.logo.split('?')[0]!.toLowerCase()
    : `name:${outlet.name.trim().toLowerCase()}`

/**
 * Lays the outlets out on the wall: each unique outlet once, and for each cell
 * the logos it cycles through, `cycle` seconds a round. Logo `k` of cell `c`
 * is outlet `(c + stride·k) mod n`, with a stride that never brings a logo
 * back within one cell's round. From six outlets up no two cells show the
 * same logo at once. Under five, the wall stands still: one logo per cell.
 */
export function logoWall(outlets: PressOutlet[]): {
  unique: PressOutlet[]
  cells: PressOutlet[][]
  cycle: number
} {
  const seen = new Set<string>()
  const unique = outlets.filter((outlet) => {
    const key = identity(outlet)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  const n = unique.length
  if (n < SLOTS) return { unique, cells: unique.map((outlet) => [outlet]), cycle: 0 }

  let stride = LOGO_CELLS
  while (Array.from({ length: SLOTS - 1 }, (_, d) => (stride * (d + 1)) % n).includes(0)) stride++
  const cells = Array.from({ length: LOGO_CELLS }, (_, c) =>
    Array.from({ length: SLOTS }, (_, k) => unique[(c + stride * k) % n]!),
  )
  return { unique, cells, cycle: SLOTS * LOGO_SLOT_SECONDS }
}
