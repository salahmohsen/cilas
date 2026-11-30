'use client'

import { useEffect } from 'react'

import { focusToken, HEADING_FOCUS, takeFocus } from './review-drafts'

/** Gives the page heading the focus a decision asked for once no row is left to take it. */
export function HeadingFocus(): null {
  useEffect(() => {
    if (takeFocus(HEADING_FOCUS)) focusToken(HEADING_FOCUS)
  }, [])
  return null
}
