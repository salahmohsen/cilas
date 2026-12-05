'use client'

import { Alert } from '@/components/arc/alert/alert'
import buttonStyles from '@/components/arc/button/button.module.css'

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
          <Alert tone="warning" title={course.message} />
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
