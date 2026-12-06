import { animate } from 'motion/react'

import { motionTokens } from '@/components/arc/motion-tokens'

/** Things that stay glide to their new place: settles in about 0.6s with no overshoot, all together (T-032). */
export const GLIDE = { type: 'spring', stiffness: 300, damping: 35 } as const

/** Where each item is now, by id. Null under reduced motion, so nothing glides. */
export const glideSnapshot = (
  items: Iterable<readonly [string, HTMLElement]>,
): Map<string, DOMRect> | null => {
  if (reduced()) return null
  return new Map([...items].map(([id, el]) => [id, el.getBoundingClientRect()]))
}

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Fades an element in where it is, for content that changes shape instead of moving. None under reduced motion. */
export const appear = (el: Element): void => {
  if (reduced()) return
  animate(
    el,
    { opacity: [0, 1] },
    { duration: motionTokens.duration.standard, ease: motionTokens.ease.enter },
  )
}

/**
 * Moves each item from where the snapshot saw it to where it is now. An item
 * the snapshot did not hold fades in where it lands, with no slide.
 */
export const glideFrom = (
  from: ReadonlyMap<string, DOMRect>,
  items: Iterable<readonly [string, HTMLElement]>,
  { fadeIn = false }: { fadeIn?: boolean } = {},
): void => {
  if (reduced()) return
  for (const [id, el] of items) {
    const was = from.get(id)
    if (!was) {
      if (fadeIn) appear(el)
      continue
    }
    const now = el.getBoundingClientRect()
    const x = was.x - now.x
    const y = was.y - now.y
    if (x || y) animate(el, { x: [x, 0], y: [y, 0] }, GLIDE)
  }
}
