import type { ReactNode } from 'react'

import { FoldButton } from './fold-button'
import styles from './shell.module.css'

/**
 * The sidebar rail: the brand row, the fold tab on its edge, then `children`.
 * The slot around the rail is the tab's containing block, so the tab sits
 * outside the rail's clip. The tab stays in the header, after the brand.
 */
export function Rail({ brand, children }: { brand: ReactNode; children: ReactNode }) {
  return (
    <div className={styles.railSlot}>
      <div className={styles.rail} data-portal-rail>
        <header>
          <div className={styles.top} data-portal-brand-row>
            {brand}
          </div>
          <FoldButton />
        </header>
        {children}
      </div>
    </div>
  )
}
