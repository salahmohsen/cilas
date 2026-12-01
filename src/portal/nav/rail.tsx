import type { ReactNode } from 'react'

import { FoldButton } from './fold-button'
import styles from './shell.module.css'
import { WorkspaceSwitcher } from './workspace-switcher'

/**
 * The sidebar rail: the area menu with the fold button, then `children`. On a
 * phone the rail is only the header, and `brand` is its logo. The slot around
 * the rail is the containing block of the fold button and of the edge strip.
 */
export function Rail({ brand, children }: { brand: ReactNode; children: ReactNode }) {
  return (
    <div className={styles.railSlot}>
      <div className={styles.rail} data-portal-rail>
        <header className={styles.head}>
          <div className={styles.top} data-portal-brand-row>
            {brand}
          </div>
          <WorkspaceSwitcher />
          <FoldButton />
        </header>
        {children}
      </div>
    </div>
  )
}
