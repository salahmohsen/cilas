'use client'

import { useEffect, useRef, type ReactNode } from 'react'

/** Under the 64px site header, with room to breathe. */
const HEADER_GAP = 80
/** Between a rail taller than the screen and the screen's bottom edge. */
const BOTTOM_GAP = 32

/**
 * laravel.com's sticky rail: one that fits the screen sticks under the header;
 * a taller one scrolls with the page until its end shows, then holds, so its
 * last block (applying) is always reachable.
 */
export function CourseRail({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const rail = ref.current
    if (!rail) return
    const place = () => {
      const top = Math.min(HEADER_GAP, window.innerHeight - rail.offsetHeight - BOTTOM_GAP)
      rail.style.top = `${top}px`
    }
    const observer = new ResizeObserver(place)
    observer.observe(rail)
    window.addEventListener('resize', place)
    place()
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', place)
    }
  }, [])
  return (
    <div className="pub-course-rail-inner" ref={ref}>
      {children}
    </div>
  )
}
