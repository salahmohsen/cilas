import { useEffect } from 'react'

import { isModalOpen, MODAL } from '@/lib/modal-open'

/** Where "/" is text. */
const TYPES_TEXT = 'input, textarea, select'
/** Where "/" belongs to what is open. */
const HOLDS_KEYS = '[role="dialog"], [role="menu"]'

/**
 * "/" focuses the page's search field, from anywhere that does not take the key
 * itself: a text field, or a dialog, menu or modal that does not hold the
 * search field.
 */
export function useSlashFocus(field: React.RefObject<HTMLInputElement | null>) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.defaultPrevented) return
      if (event.metaKey || event.ctrlKey || event.altKey) return
      const search = field.current
      if (!search) return
      const target = event.target as HTMLElement
      if (target.isContentEditable || target.closest(TYPES_TEXT)) return
      const holder = target.closest(HOLDS_KEYS)
      if (holder && !holder.contains(search)) return
      if (isModalOpen() && !search.closest(MODAL)) return
      event.preventDefault()
      search.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [field])
}
