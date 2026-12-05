'use client'

import { useFormSubmitted } from '@payloadcms/ui'
import { useEffect, useState } from 'react'

import { courseSessionGap } from '@/actions/course-session-gap'

import styles from './course-calendar.module.css'

const NOT_CHECKED = 'The sessions could not be checked. Submit again to check them.'

/**
 * After a refused submit, the submit gate's Sessions message above the
 * calendar. Sessions is a join field, which takes no check of its own, so the
 * gate's error would not stay. It asks again on each submit, so a session the
 * calendar just added counts. A failed check says so, and the next submit
 * checks again.
 */
export function SessionsGap({ courseId }: { courseId: number }) {
  const submitted = useFormSubmitted()
  const [message, setMessage] = useState<string | null>(null)
  useEffect(() => {
    if (!submitted) return setMessage(null)
    let current = true
    courseSessionGap(courseId).then(
      (gap) => current && setMessage(gap),
      () => current && setMessage(NOT_CHECKED),
    )
    return () => {
      current = false
    }
  }, [submitted, courseId])
  return message ? (
    <p className={styles.gap} role="alert">
      {message}
    </p>
  ) : null
}
