import { Info, TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'

import styles from './review-note.module.css'

const ICONS = { info: Info, warning: TriangleAlert } as const

/** A note about what waits for review: an icon and plain text, with no box. */
export function ReviewNote({ tone, children }: { tone: keyof typeof ICONS; children: ReactNode }) {
  const Icon = ICONS[tone]
  return (
    <p className={styles.note} data-tone={tone} role="status">
      <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
      <span>{children}</span>
    </p>
  )
}
