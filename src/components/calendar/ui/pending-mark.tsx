import { Clock, Trash2 } from 'lucide-react'

import type { CalendarPending } from '@/lib/calendar-items'

import type { CalendarLabels } from './calendar-labels'
import styles from './calendar.module.css'

const ICONS = { change: Clock, removal: Trash2 } as const

/**
 * The mark of an item that waits for approval: an icon and a word, so it does
 * not rest on colour. The block's own name says it too, so this is not read.
 */
export function PendingMark({
  pending,
  labels,
  short,
}: {
  pending: CalendarPending
  labels: CalendarLabels
  /** A month chip has room for the icon only. */
  short?: boolean
}) {
  const Icon = ICONS[pending]
  return (
    <span className={styles.pending} data-pending-mark={pending} aria-hidden="true">
      <Icon size={12} strokeWidth={1.75} />
      {short ? null : <span>{labels.pending[pending].face}</span>}
    </span>
  )
}
