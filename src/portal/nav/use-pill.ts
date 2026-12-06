import { animate, useMotionValue, useMotionValueEvent, useReducedMotion } from 'motion/react'
import { useEffect, useRef } from 'react'

import { MOVE_SPRING, STRETCH_SECONDS, stretchAt } from './bar-motion'

/**
 * The pill behind the current item. `ref` goes on the element that holds the bar's items: the hook
 * writes `--bar-at` there (the pill's place in item widths, springing) and `--pill-x` / `--pill-y`
 * (its stretch while it travels). `index` is the current item's place in the row, or -1 for none.
 * Before the first move the CSS reads `--bar-index` from the markup, so server HTML needs no script.
 */
export function usePill(index: number) {
  const ref = useRef<HTMLDivElement>(null)
  const reduced = useReducedMotion()
  const at = useMotionValue(Math.max(index, 0))
  const shown = useRef(index >= 0)
  const standsAt = useRef(Math.max(index, 0))

  useEffect(() => {
    const el = ref.current
    const settle = (to: number) => {
      at.jump(to)
      el?.style.setProperty('--pill-x', '1')
      el?.style.setProperty('--pill-y', '1')
    }
    const wasShown = shown.current
    shown.current = index >= 0
    if (index < 0) return settle(standsAt.current)
    standsAt.current = index
    if (reduced || !wasShown || at.get() === index) return settle(index)
    const move = animate(at, index, MOVE_SPRING)
    const grow = animate(0, STRETCH_SECONDS, {
      duration: STRETCH_SECONDS,
      ease: 'linear',
      onUpdate: (seconds) => {
        const { x, y } = stretchAt(seconds)
        el?.style.setProperty('--pill-x', x.toFixed(3))
        el?.style.setProperty('--pill-y', y.toFixed(3))
      },
    })
    return () => {
      move.stop()
      grow.stop()
    }
  }, [index, reduced, at])

  useMotionValueEvent(at, 'change', (value) => {
    ref.current?.style.setProperty('--bar-at', value.toFixed(3))
  })

  return ref
}
