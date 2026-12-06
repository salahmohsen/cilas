import type { ReactNode } from 'react'

import { Announce } from '@/portal/feedback/announce'
import { PortalPageHeader, type Crumb } from '@/portal/lists/page-header'

import styles from './page-skeleton.module.css'

/**
 * A portal page while it loads: its real header, so the title row never moves,
 * then the page's own placeholder shapes. The shell's live region reads `label`
 * once; the shapes are hidden from assistive technology.
 */
export function PageSkeleton({
  label,
  title,
  crumbs,
  home,
  toolbar,
  children,
}: {
  /** Read once by a screen reader, such as "Loading articles". */
  label: string
  title: string
  crumbs?: readonly Crumb[]
  home?: boolean
  /** Placeholder controls in the header's second row, as the page draws them. */
  toolbar?: ReactNode
  children: ReactNode
}): React.JSX.Element {
  return (
    <div aria-busy="true">
      <Announce message={label} />
      <PortalPageHeader
        title={title}
        crumbs={crumbs}
        home={home}
        toolbar={
          toolbar ? (
            <div className={styles.toolbar} aria-hidden="true">
              {toolbar}
            </div>
          ) : undefined
        }
      />
      <div aria-hidden="true">{children}</div>
    </div>
  )
}

/** A control's outline while the page loads: a field, a tab track, a button. Size it with a class. */
export function ControlSkeleton({ className }: { className?: string }): React.JSX.Element {
  return <span className={[styles.control, className].filter(Boolean).join(' ')} />
}
