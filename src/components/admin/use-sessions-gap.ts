'use client'

import { useEffect, useState } from 'react'

const NOT_CHECKED = 'The sessions could not be checked. Submit again to check them.'

/**
 * The submit gate's Sessions message while the form stays refused. It asks when
 * a submit attempt ends and when `version` changes. `submitted` alone does not
 * signal a retry: Payload leaves it true, and only `processing` goes up and down.
 */
export function useSessionsGap({
  submitted,
  processing,
  version,
  check,
}: {
  submitted: boolean
  processing: boolean
  /** The calendar's last read of the sessions. */
  version: unknown
  check: () => Promise<string | null>
}): string | null {
  const [message, setMessage] = useState<string | null>(null)
  useEffect(() => {
    if (!submitted) return setMessage(null)
    if (processing) return
    let current = true
    check().then(
      (gap) => current && setMessage(gap),
      () => current && setMessage(NOT_CHECKED),
    )
    return () => {
      current = false
    }
  }, [submitted, processing, version, check])
  return message
}
