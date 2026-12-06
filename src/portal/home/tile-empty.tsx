import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import styles from './home.module.css'

/** What a tile says when it has nothing: one line, a 16px icon and one sentence. Arc's EmptyState has no size this small. */
export function TileEmpty({
  icon: Icon,
  children,
  action,
}: {
  icon: LucideIcon
  children: ReactNode
  action?: ReactNode
}) {
  return (
    <div className={styles.emptyRow}>
      <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
      <p>{children}</p>
      {action}
    </div>
  )
}
