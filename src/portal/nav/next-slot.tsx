'use client'

import type { ReactNode } from 'react'

import { useFold } from './fold-state'
import styles from './shell.module.css'

/**
 * The room of the Next session card at the top of the rail's footer. The card
 * takes no pointer and no focus while the rail folds; at rest folded the room
 * goes to the list above.
 */
export function NextSlot({ children }: { children: ReactNode }) {
  const { folded } = useFold()
  return (
    <div className={styles.nextSlot} inert={folded || undefined}>
      {children}
    </div>
  )
}
