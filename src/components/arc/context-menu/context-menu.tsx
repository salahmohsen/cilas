'use client'

import { createPortal } from 'react-dom'
import { useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'

import { DropdownMenu, type DropdownItem } from '../dropdown-menu/dropdown-menu'
import styles from './context-menu.module.css'

export interface ContextMenuProps {
  /** What the menu belongs to. It keeps its own click, focus stop and layout. */
  children: ReactNode
  /** The same rows as a DropdownMenu's: links, submenus and separators. */
  items: DropdownItem[]
  /** The menu's accessible name. */
  label: string
  dir?: 'ltr' | 'rtl'
  /**
   * Runs once the menu is gone and focus is back on the element it was asked for from, which it gets. A row that opens
   * a dialog waits for this, so the closing menu takes no focus from it.
   */
  onClosed?: (opener: HTMLElement | SVGElement | null) => void
}

/** Where the menu starts, in the viewport. A new `key` for each time it is asked for places a fresh menu there. */
type Point = { x: number; y: number; key: number }

/** How far inside its target a menu asked for from the keyboard starts. */
const INSET = 12

/**
 * A DropdownMenu opened where it was asked for: by a right click or a long
 * press at the pointer, and by Shift+F10 or the context menu key on the
 * focused element. Closing it returns focus to that element.
 */
export function ContextMenu({ children, items, label, dir, onClosed }: ContextMenuProps) {
  const [point, setPoint] = useState<Point | null>(null)
  const [open, setOpen] = useState(false)
  const opener = useRef<HTMLElement | SVGElement | null>(null)

  /* The open menu is in a portal, but React still bubbles its events through here. */
  const own = (event: MouseEvent | KeyboardEvent) =>
    (event.target instanceof HTMLElement || event.target instanceof SVGElement) &&
    event.currentTarget.contains(event.target)
      ? event.target
      : null

  const show = (from: HTMLElement | SVGElement | null, x: number, y: number) => {
    opener.current = from
    setPoint((last) => ({ x, y, key: (last?.key ?? 0) + 1 }))
    setOpen(true)
  }

  return (
    <div
      className={styles.target}
      onContextMenu={(event) => {
        const target = own(event)
        if (!target) return
        event.preventDefault()
        // A pointer can land on a part of the element that takes focus.
        show(
          target.closest<HTMLElement>('a[href], button, input, textarea, select, [tabindex]'),
          event.clientX,
          event.clientY,
        )
      }}
      onKeyDown={(event) => {
        const target = own(event)
        if (!target || !(event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')))
          return
        // Also stops the browser's own contextmenu event for these keys.
        event.preventDefault()
        const box = target.getBoundingClientRect()
        show(target, dir === 'rtl' ? box.right - INSET : box.left + INSET, box.top + INSET)
      }}
    >
      {children}
      {point &&
        createPortal(
          <DropdownMenu
            key={point.key}
            label={label}
            items={items}
            dir={dir}
            align="start"
            open={open}
            onOpenChange={setOpen}
            onCloseAutoFocus={(event) => {
              event.preventDefault()
              opener.current?.focus()
              onClosed?.(opener.current)
            }}
            trigger={
              /* The point the menu is placed against. It only lends the menu its name. */
              <button
                type="button"
                className={styles.anchor}
                style={{ left: point.x, top: point.y }}
                tabIndex={-1}
                aria-hidden="true"
              >
                {label}
              </button>
            }
          />,
          document.body,
        )}
    </div>
  )
}

export default ContextMenu
