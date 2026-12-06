'use client'

import { motion, useMotionValue, useTransform, type MotionStyle } from 'motion/react'
import { useEffect, useRef, type ReactNode } from 'react'

import { useFold } from './fold-state'
import styles from './shell.module.css'

/** The fold progress at which the card is gone and the list above has all of its room. */
const GONE_AT = 0.75

/**
 * The room of the Next session card at the top of the rail's footer. As the rail folds, the card goes down and
 * the room closes with it, from the one fold progress, so the list follows the card's top edge and nothing is
 * left to move at rest. The card takes no pointer and no focus while the rail folds.
 */
export function NextSlot({ children }: { children: ReactNode }) {
  const { folded, progress, moving } = useFold()
  const slot = useRef<HTMLDivElement>(null)
  // WARNING: keep the card's height only while the observer watches it; a kept one goes stale when the window changes.
  const observed = useMotionValue(0)
  const gone = useTransform(progress, [0, GONE_AT], [0, 1])
  const height = useTransform(() => {
    const share = gone.get()
    const known = observed.get()
    if (share === 0 || share === 1) return share ? '0px' : 'auto'
    const card = slot.current?.firstElementChild as HTMLElement | null | undefined
    return `${(1 - share) * (known || card?.offsetHeight || 0)}px`
  })
  const isMoving = moving !== null
  useEffect(() => {
    const card = slot.current?.firstElementChild
    if (!isMoving || !(card instanceof HTMLElement)) return
    const observer = new ResizeObserver(() => observed.set(card.offsetHeight))
    observer.observe(card)
    return () => {
      observer.disconnect()
      observed.set(0)
    }
  }, [isMoving, observed])
  return (
    <motion.div
      ref={slot}
      className={styles.nextSlot}
      style={{ '--next-exit': gone, height } as MotionStyle}
      inert={folded || undefined}
    >
      {children}
    </motion.div>
  )
}
