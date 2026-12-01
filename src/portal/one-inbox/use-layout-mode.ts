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
export function useLayoutMode(ref: RefObject<HTMLElement | null>): {
  mode: LayoutMode
  /** False on the first render, before the CSS was read: `mode` is then a guess, not the layout. */
  measured: boolean
} {
  const [mode, setMode] = useState<LayoutMode>('docked')
  const [measured, setMeasured] = useState(false)
  useLayoutEffect(() => {
    const node = ref.current
    if (!node) return
    if (typeof ResizeObserver === 'undefined') {
      setMeasured(true)
      return
    }
    const read = () => {
      const value = getComputedStyle(node).getPropertyValue('--one-inbox-layout').trim()
      if (isMode(value)) setMode(value)
      setMeasured(true)
    }
    read()
    const observer = new ResizeObserver(read)
    observer.observe(node)
    return () => observer.disconnect()
  }, [ref])
  return { mode, measured }
}
