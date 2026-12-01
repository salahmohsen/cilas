import { useLayoutEffect, useState, type RefObject } from 'react'

/**
 * `single`: one pane. `split`: list and thread, details in a drawer.
 * `docked`: list, thread and details side by side.
 */
export type LayoutMode = 'single' | 'split' | 'docked'

const isMode = (value: string): value is LayoutMode =>
  value === 'single' || value === 'split' || value === 'docked'

/**
 * The layout the CSS chose from the room of the Inbox. The widths are written
 * once, in the container queries of `one-inbox.module.css`, which set
 * `--one-inbox-layout`. The first render, on the server too, is `docked`.
 */
export function useLayoutMode(ref: RefObject<HTMLElement | null>): LayoutMode {
  const [mode, setMode] = useState<LayoutMode>('docked')
  useLayoutEffect(() => {
    const node = ref.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const read = () => {
      const value = getComputedStyle(node).getPropertyValue('--one-inbox-layout').trim()
      if (isMode(value)) setMode(value)
    }
    read()
    const observer = new ResizeObserver(read)
    observer.observe(node)
    return () => observer.disconnect()
  }, [ref])
  return mode
}
