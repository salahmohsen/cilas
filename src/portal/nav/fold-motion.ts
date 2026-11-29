import { animate, type MotionValue } from 'motion/react'

/**
 * The rail's two springs, with no bounce: opening feels like a panel open
 * (--duration-slow, 400ms) and closing, which is faster, like a panel close
 * (--duration-medium, 350ms).
 */
const SECONDS = { open: 0.4, close: 0.35 }

/** The fastest a critically damped spring of `seconds` may start toward its end, `distance` away, and still not pass it. */
const fastest = (seconds: number, distance: number) => ((2 * Math.PI) / (1.2 * seconds)) * distance

/**
 * Springs the fold progress (0 open, 1 folded) to one end from wherever it is,
 * with `velocity` in progress per second: the pointer's after a drag, and the
 * running spring's own when none is given, so a reversal turns smoothly.
 */
export const springFold = (
  progress: MotionValue<number>,
  folded: boolean,
  velocity: number,
  onComplete: () => void,
) => {
  const target = folded ? 1 : 0
  const seconds = folded ? SECONDS.close : SECONDS.open
  const distance = target - progress.get()
  const limit = fastest(seconds, Math.abs(distance))
  // A hard flick toward the end is slowed to what lands on it without passing.
  const start =
    velocity * distance > 0 ? Math.sign(distance) * Math.min(Math.abs(velocity), limit) : velocity
  animate(progress, target, {
    type: 'spring',
    visualDuration: seconds,
    bounce: 0,
    velocity: start,
    onComplete,
  })
}
