'use client'

import { useFormSubmitted } from '@payloadcms/ui'
import { useEffect, useState } from 'react'

import { courseSessionGap } from '@/actions/course-session-gap'

import styles from './course-calendar.module.css'

/**
 * After a refused submit, the submit gate's Sessions message above the
 * calendar. Sessions is a join field, which takes no check of its own, so the
 * gate's error would not stay. It asks again on each submit, so a session the
 * calendar just added counts.
 */
export function SessionsGap({ courseId }: { courseId: number }) {
  const submitted = useFormSubmitted()
  const [message, setMessage] = useState<string | null>(null)
  useEffect(() => {
    if (!submitted) return setMessage(null)
    let current = true
    void courseSessionGap(courseId).then((gap) => {
      if (current) setMessage(gap)
    })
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
