'use client'

import { useEffect } from 'react'

import { HEADING_FOCUS, landFocus, takeFocus } from './review-drafts'

/** Gives the page heading the focus a decision asked for once no row is left to take it. */
export function HeadingFocus(): null {
  // Each render asks: the request waits for the route it names (`takeFocus`).
  useEffect(() => {
    if (takeFocus(HEADING_FOCUS)) landFocus(HEADING_FOCUS)
  })
  return null
}
