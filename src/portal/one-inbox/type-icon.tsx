import {
  Bell,
  BookOpen,
  CalendarClock,
  FileText,
  Library,
  UserPlus,
  type LucideIcon,
} from 'lucide-react'

import type { RowType } from './thread-model'
import styles from './type-icon.module.css'

const GLYPHS: Record<RowType, LucideIcon> = {
  article: FileText,
  course: BookOpen,
  publication: Library,
  applicants: UserPlus,
  sessions: CalendarClock,
  update: Bell,
}

/** The glyph of a row type, in the type's colour. The type word always stands beside it. */
export function TypeIcon({ type, size }: { type: RowType; size: number }): React.JSX.Element {
  const Glyph = GLYPHS[type]
  return (
    <Glyph
      className={styles.icon}
      data-type={type}
      size={size}
      strokeWidth={1.75}
      aria-hidden="true"
    />
  )
}
