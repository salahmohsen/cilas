import { ChevronLeft } from 'lucide-react'

import { headerAction } from '@/portal/lists/header-action'
import headerStyles from '@/portal/lists/page-header.module.css'

import styles from './document.module.css'

/** The way back to the review row the reader came from. Its chevron points back in both directions. */
export function BackToInbox({ href, label }: { href: string; label: string }): React.JSX.Element {
  return (
    <a className={headerAction.secondary} data-document-back href={href}>
      <ChevronLeft className={styles.backIcon} size={16} strokeWidth={1.75} aria-hidden="true" />
      <span className={headerStyles.actionLabel}>{label}</span>
    </a>
  )
}
