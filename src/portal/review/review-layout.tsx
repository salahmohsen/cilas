import type { ReactNode } from 'react'

import { ScrollArea } from '@/components/arc/scroll-area/scroll-area'

import styles from './review.module.css'

/**
 * The two columns of To review: the list and the pane, each its own scroller
 * from 700 px up. Under it the page scrolls, and `view` says which column
 * shows. Labels name a column that has to be scrolled by keyboard.
 */
export function ReviewLayout({
  view,
  list,
  pane,
  listLabel,
  paneLabel,
  children,
}: {
  view: 'list' | 'pane'
  list: ReactNode
  pane: ReactNode
  listLabel: string
  paneLabel: string
  /** What sits above the columns: the back link and the heading. */
  children?: ReactNode
}): React.JSX.Element {
  return (
    <div className={styles.review} data-review-view={view}>
      {children}
      <div className={styles.columns}>
        <ScrollArea
          className={styles.listColumn}
          viewportTabIndex={-1}
          scrollLabel={listLabel}
          data-review-column="list"
        >
          {list}
        </ScrollArea>
        <ScrollArea
          className={styles.paneColumn}
          fade={0}
          viewportClassName={styles.paneViewport}
          viewportTabIndex={-1}
          scrollLabel={paneLabel}
          data-review-column="pane"
        >
          {pane}
        </ScrollArea>
      </div>
    </div>
  )
}
