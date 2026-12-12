'use client'

import { motion, useTransform, type MotionStyle } from 'motion/react'
import { useLayoutEffect, useRef, type ReactNode } from 'react'

import { usePathname } from '@/i18n/navigation'
import { PORTAL_PATH } from '@/lib/portal-path'

import { useFold } from './fold-state'
import styles from './shell.module.css'

/** The fold progress at which the card is gone and the list above has all of its room. */
const GONE_AT = 0.75

/**
 * The room of the Next session card at the top of the rail's footer. Hidden on Portal Home so the
 * sidebar spaces list runs cleanly down to the account trigger without duplicating the Home banner.
 * As the rail folds, the card goes down and the room closes with it, from the one fold progress, so
 * the list follows the card's top edge and nothing is left to move at rest. The card takes no pointer
 * and no focus while the rail folds. A box that is always there holds the card, so its height is
 * measured whenever the card shows, also when the card shows after the fold starts.
 */
export function NextSlot({ children }: { children: ReactNode }) {
  // Portal Home shows the Next session band itself.
  const onHome = usePathname() === PORTAL_PATH
  const { folded, progress, moving } = useFold()
  const slot = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const gone = useTransform(progress, [0, GONE_AT], [0, 1])
  const isMoving = moving !== null
  useLayoutEffect(() => {
    const room = slot.current
    const card = box.current
    if (!room || !card || !isMoving || onHome) return
    // WARNING: keep the card's height only while the observer watches it; a kept one goes stale when the window changes.
    const observer = new ResizeObserver((entries) => {
      const size = entries.at(-1)?.borderBoxSize[0]?.blockSize ?? card.offsetHeight
      room.style.setProperty('--next-card', `${size}px`)
    })
    observer.observe(card)
    return () => {
      observer.disconnect()
      room.style.removeProperty('--next-card')
    }
  }, [isMoving, onHome])
  if (onHome) return null
  return (
    <motion.div
      ref={slot}
      className={styles.nextSlot}
      style={{ '--next-exit': gone } as MotionStyle}
      inert={folded || undefined}
    >
      <div ref={box} className={styles.nextBox}>
        {children}
      </div>
    </motion.div>
  )
}
