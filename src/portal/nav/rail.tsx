import type { ReactNode } from 'react'

import type { AdminView } from '@/access'

import { FoldButton } from './fold-button'
import styles from './shell.module.css'
import { WorkspaceSwitcher } from './workspace-switcher'

/**
 * The sidebar rail: the area menu with the fold button, then `children`. A phone
 * does not show it. The slot around the rail is the containing block of the fold
 * button and of the edge strip.
 */
export function Rail({ view = null, children }: { view?: AdminView | null; children: ReactNode }) {
  return (
    <div className={styles.railSlot}>
      <div className={styles.rail} data-portal-rail>
        <header className={styles.head}>
          <WorkspaceSwitcher view={view} />
          <FoldButton />
        </header>
        {children}
      </div>
    </div>
  )
}
