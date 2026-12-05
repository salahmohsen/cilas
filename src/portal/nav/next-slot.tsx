'use client'

import { motion, useTransform, type MotionStyle } from 'motion/react'
import { useRef, type ReactNode } from 'react'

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
  const { folded, progress } = useFold()
  const slot = useRef<HTMLDivElement>(null)
  // Read once on the way out of the open end: the card keeps its open width, so its height holds for the fold.
  const cardHeight = useRef(0)
  const gone = useTransform(progress, [0, GONE_AT], [0, 1])
  const height = useTransform(gone, (share) => {
    if (share === 0) {
      cardHeight.current = 0
      return 'auto'
    }
    if (share === 1) return '0px'
    cardHeight.current ||=
      (slot.current?.firstElementChild as HTMLElement | null)?.offsetHeight ?? 0
    return `${(1 - share) * cardHeight.current}px`
  })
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
