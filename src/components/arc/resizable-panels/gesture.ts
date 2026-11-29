/** How far in px a handle can be pulled past a limit before it stops giving. */
const STRETCH = 44
export const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value))
/** Past a limit every pixel costs more, like pulling against elastic. */
const rubber = (overshoot: number) => (overshoot * STRETCH * 0.55) / (STRETCH + 0.55 * overshoot)
export const band = (value: number, lo: number, hi: number) =>
  value < lo ? lo - rubber(lo - value) : value > hi ? hi + rubber(value - hi) : value
/** Short momentum projection, used only to decide whether a flick collapses or restores a pane. */
export const project = (velocity: number, rate = 0.99) => ((velocity / 1000) * rate) / (1 - rate)
/** Pointer speed in px per second over the last 90ms of `[time, x]` samples; 0 once the pointer rests. */
export function velocityOf(samples: [number, number][], now: number) {
  const recent = samples.filter(([time]) => now - time <= 90)
  const first = recent[0],
    last = recent[recent.length - 1]
  if (!first || !last || recent.length < 2 || now - last[0] > 50) return 0
  const [firstTime, firstX] = first,
    [lastTime, lastX] = last
  return lastTime > firstTime ? (lastX - firstX) / ((lastTime - firstTime) / 1000) : 0
}
