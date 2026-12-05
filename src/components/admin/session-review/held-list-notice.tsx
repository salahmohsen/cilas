'use client'

import buttonStyles from '@/components/arc/button/button.module.css'
import { ReviewNote } from '@/components/review-note'

import styles from './session-review.module.css'

/** Above the Sessions list: the changes that wait, which no row of the list shows. */
export function HeldListNotice({
  courses,
  openCalendar,
}: {
  courses: { key: string; message: string; href: string }[]
  openCalendar: string
}) {
  return (
    <ul className={styles.list}>
      {courses.map((course) => (
        <li key={course.key} className={styles.banner}>
          <ReviewNote tone="warning">{course.message}</ReviewNote>
          <a
            className={`${buttonStyles.button} ${buttonStyles.secondary} ${buttonStyles.sm}`}
            href={course.href}
          >
            {openCalendar}
          </a>
        </li>
      ))}
    </ul>
  )
}
