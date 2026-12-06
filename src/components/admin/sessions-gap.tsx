'use client'

import { useFormProcessing, useFormSubmitted } from '@payloadcms/ui'
import { useCallback } from 'react'

import { courseSessionGap } from '@/actions/course-session-gap'

import styles from './course-calendar.module.css'
import { useSessionsGap } from './use-sessions-gap'

/**
 * After a refused submit, the submit gate's Sessions message above the
 * calendar. Sessions is a join field, which takes no check of its own, so the
 * gate's error would not stay.
 */
export function SessionsGap({ courseId, version }: { courseId: number; version: unknown }) {
  const check = useCallback(() => courseSessionGap(courseId), [courseId])
  const message = useSessionsGap({
    submitted: useFormSubmitted(),
    processing: useFormProcessing(),
    version,
    check,
  })
  return message ? (
    <p className={styles.gap} role="alert">
      {message}
    </p>
  ) : null
}
