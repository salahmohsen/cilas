'use client'

import { Button } from '@payloadcms/ui'

/** The session's Save on a finished course, as Payload draws Save. */
export function SendForReviewButton({
  label,
  busy,
  onClick,
}: {
  label: string
  busy?: boolean
  onClick: () => void
}) {
  return (
    <Button buttonStyle="primary" disabled={busy} margin={false} onClick={onClick} type="button">
      {label}
    </Button>
  )
}
