'use client'

import { useEffect } from 'react'

import { focusNewRow } from '@/portal/feedback/focus-new-row'

/**
 * After Show more: the link carries `focus` (P13), so focus moves to the
 * first new row of the list, one announcement says how many rows came,
 * and `focus` leaves the URL, so a reload moves no focus. An index past
 * the last row (a page count from an old URL) does nothing.
 */
export function NewRowsFocus({
  firstNewIndex,
  message,
  focus,
}: {
  firstNewIndex: number
  message: string
  focus: boolean
}): null {
  useEffect(() => {
    if (!focus) return
    // Each row has one title link, in the grid and the table alike.
    const link = document.querySelectorAll<HTMLElement>('[data-list-rows] a[data-row-title]')[
      firstNewIndex
    ]
    if (!link) return
    focusNewRow(link, message)
  }, [focus, firstNewIndex, message])
  return null
}
