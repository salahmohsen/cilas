import { useCallback, useEffect, useRef } from 'react'

/** Moves focus to the one element marked `data-inbox-focus="<name>"`. */
export const focusMarked = (name: string) => () =>
  document.querySelector<HTMLElement>(`[data-inbox-focus="${name}"]`)?.focus()

/**
 * Focus that has to wait for an element: for the next render, or for an overlay
 * to close. An overlay keeps focus inside it until it is gone, so a target
 * outside it can only take focus then.
 */
export function useFocusAfter() {
  const onRender = useRef<(() => void) | null>(null)
  const onClose = useRef<(() => void) | null>(null)

  useEffect(() => {
    const run = onRender.current
    onRender.current = null
    run?.()
  })

  return {
    afterRender: useCallback((run: () => void) => {
      onRender.current = run
    }, []),
    afterClose: useCallback((run: () => void) => {
      onClose.current = run
    }, []),
    /** The overlay's `onCloseAutoFocus`: the waiting target, else `fallback`. */
    closed: useCallback((event: Event, fallback: () => void) => {
      event.preventDefault()
      const run = onClose.current ?? fallback
      onClose.current = null
      run()
    }, []),
  }
}
