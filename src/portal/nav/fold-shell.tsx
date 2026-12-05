'use client'

import { motion, type MotionStyle } from 'motion/react'
import type { ReactNode } from 'react'

import { useFold } from './fold-state'
import styles from './shell.module.css'

/**
 * The portal shell's grid. It writes the fold progress to `--rail-fold`, which
 * shell.module.css reads for the rail's width, its covers' corners and the
 * reveal of its words. The server renders it at the cookie's end.
 */
export function FoldShell({ children }: { children: ReactNode }) {
  const { folded, progress, moving } = useFold()
  return (
    <motion.div
      className={styles.shell}
      style={{ '--rail-fold': progress } as MotionStyle}
      data-page="spaces"
      data-portal-shell
      suppressHydrationWarning
      data-fold-to={folded ? 'folded' : undefined}
      data-fold-moving={moving ?? undefined}
    >
      {children}
    </motion.div>
  )
}
