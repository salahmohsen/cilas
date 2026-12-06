/**
 * The phone bar's motion, as measured on Arc's glass tab bar (2026-12-06, 60 Hz frames).
 * Both springs are critically damped (damping = 2 * sqrt(stiffness)), so a reversal never overshoots.
 */

/** Size change: bar width and height, slot width, icon lift, pill size and label opacity all follow it. */
export const SIZE_SPRING = { type: 'spring', stiffness: 340, damping: 37 } as const

/** The pill's travel from one item to another. */
export const MOVE_SPRING = { type: 'spring', stiffness: 306, damping: 35 } as const

/** How long the pill's stretch lasts, in seconds. */
export const STRETCH_SECONDS = 0.6

/** While the pill travels it stretches along the row and dips, then lifts and settles: seconds, extra width share, extra height share. */
const STRETCH: readonly (readonly [number, number, number])[] = [
  [0, 0, 0],
  [0.05, 0.16, -0.05],
  [0.1, 0.2, -0.017],
  [0.15, 0.22, 0.018],
  [0.2, 0.17, 0.059],
  [0.25, 0.135, 0.078],
  [0.3, 0.1, 0.072],
  [0.35, 0.07, 0.054],
  [0.45, 0.02, 0.01],
  [STRETCH_SECONDS, 0, 0],
]

/** The pill's scale `x` and `y` at `seconds` into a move: 1 and 1 at rest, before and after. */
export const stretchAt = (seconds: number): { x: number; y: number } => {
  const at = Math.min(Math.max(seconds, 0), STRETCH_SECONDS)
  const next = STRETCH.findIndex(([time]) => time >= at)
  const [t1, x1, y1] = STRETCH[Math.max(next, 1)] ?? [0, 0, 0]
  const [t0, x0, y0] = STRETCH[Math.max(next, 1) - 1] ?? [0, 0, 0]
  const k = t1 === t0 ? 1 : (at - t0) / (t1 - t0)
  return { x: 1 + x0 + (x1 - x0) * k, y: 1 + y0 + (y1 - y0) * k }
}
