'use client'

import type { ReactNode } from 'react'

import { useFold } from './fold-state'
import styles from './shell.module.css'

/**
 * The room of the Next session card at the top of the rail's footer. It keeps
 * its height folded too, so folding never resizes the list above it, and the
 * card in it takes no pointer and no focus there.
 */
export function NextSlot({ children }: { children: ReactNode }) {
  const { folded } = useFold()
  return (
    <div className={styles.nextSlot} inert={folded || undefined}>
      {children}
    </div>
  )
}
