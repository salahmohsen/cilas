import { useCallback, useEffect, useRef, useState } from 'react'

/** Moves focus to the one element marked `data-inbox-focus="<name>"`. */
export const focusMarked = (name: string) => () =>
  document.querySelector<HTMLElement>(`[data-inbox-focus="${name}"]`)?.focus()

/**
 * Focus that has to wait for an element: for the render of the state change
 * that makes it, or for an overlay to close. An overlay keeps focus inside it
 * until it is gone, so a target outside it can only take focus then.
 */
export function useFocusAfter() {
  // WARNING: the request lives in state so only the commit that holds it runs it. A ref read by an
  // effect without deps was also taken by an older commit whose effects were still waiting. On a
  // phone the target was then still `display: none`, and the focus was lost.
  const [render, setRender] = useState<{ run: () => void } | null>(null)
  const onClose = useRef<(() => void) | null>(null)

  useEffect(() => {
    render?.run()
  }, [render])

  return {
    afterRender: useCallback((run: () => void) => setRender({ run }), []),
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
