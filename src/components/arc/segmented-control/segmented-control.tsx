'use client'

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { LayoutGroup, motion, useReducedMotion } from 'motion/react'
import { motionTokens } from '../lib/motion-tokens'
import styles from './segmented-control.module.css'

export interface Segment {
  value: string
  label: string
  /** Optional content after the label, such as a badge. */ accessory?: ReactNode
  /** Shown in place of the label, which then names the button for screen readers and in its tooltip. */
  icon?: ReactNode
}
export interface SegmentedControlProps {
  options: Segment[]
  value: string
  onValueChange: (value: string) => void
  label?: string
  /** Called when the pointer or focus reaches an option, before it is chosen. Use it to start loading what that option shows. */
  onOptionIntent?: (value: string) => void
  /** Use the standard control height as the minimum target size on coarse pointers. */
  touchTargets?: boolean
  className?: string
}

export default function SegmentedControl({
  options,
  value,
  onValueChange,
  label,
  onOptionIntent,
  touchTargets,
  className,
}: SegmentedControlProps) {
  const id = useId()
  const reduced = useReducedMotion()
  const track = useRef<HTMLDivElement>(null)

  // When the options are wider than the container, the track scrolls inside itself. Edges fade only on the side with more to see.
  useLayoutEffect(() => {
    const node = track.current
    if (!node) return
    // The fades are physical (the mask runs left to right). In rtl, scrollLeft runs from 0 down to minus the overflow.
    const edges = () => {
      const overflow = node.scrollWidth - node.clientWidth
      const fromLeft =
        getComputedStyle(node).direction === 'rtl' ? overflow + node.scrollLeft : node.scrollLeft
      node.toggleAttribute('data-fade-start', fromLeft > 1)
      node.toggleAttribute('data-fade-end', overflow - fromLeft > 1)
    }
    edges()
    node.addEventListener('scroll', edges, { passive: true })
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(edges)
    observer?.observe(node)
    return () => {
      node.removeEventListener('scroll', edges)
      observer?.disconnect()
    }
  }, [options.length])

  // The selected option is always scrolled fully into view, with a little room so it clears the fade.
  const first = useRef(true)
  useEffect(() => {
    const node = track.current
    const button = node?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (!node || !button || node.scrollWidth <= node.clientWidth) {
      first.current = false
      return
    }
    // Measured on screen, so it holds in rtl too, where scrollLeft is zero or negative.
    const room = 20
    const box = button.getBoundingClientRect()
    const view = node.getBoundingClientRect()
    const by =
      box.left - room < view.left
        ? box.left - room - view.left
        : box.right + room > view.right
          ? box.right + room - view.right
          : 0
    if (by)
      node.scrollBy({
        left: by,
        behavior: first.current || reduced ? 'auto' : 'smooth',
      })
    first.current = false
  }, [value, reduced])

  // Arrow keys, Home and End move the selection like a tab list; only the selected option is a tab stop.
  const selectedIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  )
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const last = options.length - 1
    const target =
      event.key === 'ArrowRight' || event.key === 'ArrowDown'
        ? selectedIndex === last
          ? 0
          : selectedIndex + 1
        : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
          ? selectedIndex === 0
            ? last
            : selectedIndex - 1
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? last
              : -1
    if (target < 0 || !options[target]) return
    event.preventDefault()
    onValueChange(options[target].value)
    track.current
      ?.querySelector<HTMLElement>(`[data-value="${CSS.escape(options[target].value)}"]`)
      ?.focus({ preventScroll: true })
  }

  return (
    <div
      className={`${styles.root} ${className ?? ''}`}
      data-touch-targets={touchTargets || undefined}
      role="group"
      aria-label={label}
    >
      <LayoutGroup id={id}>
        <motion.div ref={track} layoutScroll className={styles.track}>
          {options.map((option, index) => (
            <button
              key={option.value}
              id={`${id}-${option.value}`}
              className={styles.button}
              type="button"
              data-value={option.value}
              data-icon-only={option.icon ? '' : undefined}
              aria-label={option.icon ? option.label : undefined}
              title={option.icon ? option.label : undefined}
              aria-pressed={value === option.value}
              tabIndex={index === selectedIndex ? 0 : -1}
              onClick={() => onValueChange(option.value)}
              onKeyDown={onKeyDown}
              onPointerEnter={onOptionIntent ? () => onOptionIntent(option.value) : undefined}
              onFocus={onOptionIntent ? () => onOptionIntent(option.value) : undefined}
            >
              {value === option.value && (
                <motion.span
                  className={styles.selection}
                  layoutId="selection"
                  layoutDependency={value}
                  transition={reduced ? { duration: 0 } : motionTokens.spring.morph}
                  aria-hidden="true"
                />
              )}
              <span className={styles.label}>
                {option.icon ?? option.label}
                {option.accessory}
              </span>
            </button>
          ))}
        </motion.div>
      </LayoutGroup>
    </div>
  )
}
