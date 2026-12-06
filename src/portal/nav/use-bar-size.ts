import { animate, useMotionValue, useMotionValueEvent, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'

import { motionTokens } from '@/components/arc/lib/motion-tokens'

import { createScrollTracker, readScroll, type BarSize } from './bar-scroll'
import { WIDE } from './breakpoint'

/** Arc's `smooth` spring: critically damped, so a reversal turns without overshoot. */
const SPRING = motionTokens.spring.smooth

/**
 * The phone bar's size, `full` or `compact`. Page scrolling moves it (see
 * `bar-scroll.ts`); `full()` brings it back. `ref` goes on the bar: the hook
 * writes `--bar-shrink` there, 0 full to 1 compact, and nowhere else.
 */
export function useBarSize(pathname: string) {
  const ref = useRef<HTMLElement>(null)
  const [tracker] = useState(createScrollTracker)
  const [size, setSize] = useState<BarSize>('full')
  const shrink = useMotionValue(0)
  const reduced = useReducedMotion()

  const full = () => {
    tracker.set('full')
    setSize('full')
  }

  // A page change opens on its own scroll position: the bar starts full there.
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  useEffect(full, [pathname])

  useEffect(() => {
    const wide = window.matchMedia(WIDE)
    let frame = 0
    let target: EventTarget | null = null
    const flush = () => {
      frame = 0
      const reading = readScroll(target)
      if (reading) setSize(tracker.read(reading))
    }
    const onScroll = (event: Event) => {
      target = event.target
      if (!frame) frame = requestAnimationFrame(flush)
    }
    const detach = () => {
      document.removeEventListener('scroll', onScroll, { capture: true })
      cancelAnimationFrame(frame)
      frame = 0
    }
    // Where the sidebar shows, the bar does not: nothing to size, so no listener.
    const follow = () => {
      detach()
      if (wide.matches) return
      document.addEventListener('scroll', onScroll, { capture: true, passive: true })
    }
    follow()
    wide.addEventListener('change', follow)
    return () => {
      wide.removeEventListener('change', follow)
      detach()
    }
  }, [tracker])

  useEffect(() => {
    const end = size === 'compact' ? 1 : 0
    if (reduced) {
      shrink.jump(end)
      return
    }
    // From wherever the bar is and at the speed it has: a reversal never restarts.
    const run = animate(shrink, end, SPRING)
    return () => run.stop()
  }, [size, reduced, shrink])

  useMotionValueEvent(shrink, 'change', (value) => {
    ref.current?.style.setProperty('--bar-shrink', value.toFixed(3))
  })

  return { ref, size, full }
}
