import { ChevronLeft } from 'lucide-react'

import buttonStyles from '@/components/arc/button/button.module.css'

import headerStyles from '@/portal/lists/page-header.module.css'

import styles from './document.module.css'

/** The way back to the review row the reader came from. Its chevron points back in both directions. */
export function BackToInbox({ href, label }: { href: string; label: string }): React.JSX.Element {
  return (
    <a
      className={`${buttonStyles.button} ${buttonStyles.secondary} ${buttonStyles.sm} ${headerStyles.action}`}
      data-document-back
      href={href}
    >
      <ChevronLeft className={styles.backIcon} size={16} strokeWidth={1.75} aria-hidden="true" />
      <span className={headerStyles.actionLabel}>{label}</span>
    </a>
  )
}
