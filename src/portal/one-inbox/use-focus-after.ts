import { useCallback, useEffect, useRef } from 'react'

/** Moves focus to the one element marked `data-inbox-focus="<name>"`. */
export const focusMarked = (name: string) => () =>
  document.querySelector<HTMLElement>(`[data-inbox-focus="${name}"]`)?.focus()

/**
 * Focus that has to wait for the next render. While an overlay holds focus the
 * wait lasts until it closes: `release` then moves focus, to the waiting target
 * or to `fallback`.
 */
export function useFocusAfter() {
  const wanted = useRef<(() => void) | null>(null)
  const held = useRef(false)

  useEffect(() => {
    if (held.current) return
    const run = wanted.current
    wanted.current = null
    run?.()
  })

  return {
    after: useCallback((run: () => void) => {
      wanted.current = run
    }, []),
    hold: useCallback(() => {
      held.current = true
    }, []),
    release: useCallback((event: Event, fallback: () => void) => {
      event.preventDefault()
      held.current = false
      const run = wanted.current ?? fallback
      wanted.current = null
      run()
    }, []),
  }
}
