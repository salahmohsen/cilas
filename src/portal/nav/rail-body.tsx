'use client'

import { useEffect, useRef, type ReactNode } from 'react'

import { useFold } from './fold-state'
import styles from './shell.module.css'

/**
 * The rail between its header and its controls: `children` fill it, and `next`
 * lies over their end, so folding never resizes them. It writes the height of
 * `next` to `--next-slot-height`, which the sidebar's scroller keeps clear.
 * Folded, `next` takes no pointer and no focus.
 */
export function RailBody({ children, next }: { children: ReactNode; next: ReactNode }) {
  const { folded } = useFold()
  const body = useRef<HTMLDivElement>(null)
  const slot = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      body.current!.style.setProperty('--next-slot-height', `${entry!.contentRect.height}px`)
    })
    observer.observe(slot.current!)
    return () => observer.disconnect()
  }, [])
  return (
    <div ref={body} className={styles.railBody}>
      {children}
      <div ref={slot} className={styles.nextSlot} inert={folded || undefined}>
        {next}
      </div>
    </div>
  )
}
