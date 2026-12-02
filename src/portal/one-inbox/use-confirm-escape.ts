import { useEffect, type RefObject } from 'react'

/**
 * Escape inside `ref` calls `cancel` and goes no further, while `active`. A
 * dialog, a sheet and the keys of the Inbox all take Escape before a React
 * handler runs, so it is read on the window, ahead of them.
 */
export function useConfirmEscape(
  active: boolean,
  ref: RefObject<HTMLElement | null>,
  cancel: () => void,
) {
  useEffect(() => {
    if (!active) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !ref.current?.contains(event.target as Node)) return
      event.preventDefault()
      event.stopPropagation()
      cancel()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  })
}
