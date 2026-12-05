import { useEffect } from 'react'

import { isModalOpen } from '@/portal/pending/modal-open'

/** Where "/" is text, or belongs to what is open. */
const TAKES_KEYS = 'input, textarea, select, [role="dialog"], [role="menu"]'

/** "/" focuses the page's search field, from anywhere that does not take the key itself. */
export function useSlashFocus(field: React.RefObject<HTMLInputElement | null>) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.defaultPrevented) return
      if (event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target as HTMLElement
      if (target.isContentEditable || target.closest(TAKES_KEYS)) return
      if (isModalOpen()) return
      event.preventDefault()
      field.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [field])
}
