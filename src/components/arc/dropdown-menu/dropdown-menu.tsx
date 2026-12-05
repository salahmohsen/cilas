'use client'

import { cloneElement, Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, FocusEvent, ReactElement, ReactNode } from 'react'
import * as DropdownPrimitive from '@radix-ui/react-dropdown-menu'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { motionTokens } from '../lib/motion-tokens'
import styles from './dropdown-menu.module.css'

export interface DropdownItem {
  label: string
  /** A second line under the label, such as what the row opens. */
  description?: string
  onSelect?: () => void
  /** Called as the pointer or focus reaches or presses the item, to fetch what it opens. */
  onPreload?: () => void
  disabled?: boolean
  icon?: ReactNode
  destructive?: boolean
  separatorBefore?: boolean
  /** Makes the row a choice of a group: a screen reader hears whether it is the current one. */
  checked?: boolean
  /** With `checked`: one of several choices that can hold together. A pick leaves the menu open. */
  multiple?: boolean
  /** A mark at the end of the row, such as an arrow on a row that leaves the page. */
  trailing?: ReactNode
  /** The element the row renders as, such as a link. The row's content becomes its children. */
  render?: ReactElement<{ children?: ReactNode }>
  /** Rows of a submenu that this row opens beside the menu. */
  items?: DropdownItem[]
  /** One line above the submenu's rows that says what they do. */
  hint?: string
}
export interface DropdownMenuProps {
  label: string
  items: DropdownItem[]
  icon?: ReactNode
  /** Shows only the icon; the label stays as the trigger's accessible name. */
  iconOnly?: boolean
  /** A button of your own as the trigger. It names itself. */
  trigger?: ReactElement
  /** The menu's direction: it sets which side a submenu opens on and which arrow key opens it. */
  dir?: 'ltr' | 'rtl'
  /** Which edge of the trigger the menu lines up with. */
  align?: 'start' | 'end'
  /** Pass both to open and close it yourself, as a context menu must. */
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** Runs as focus is about to go back to the trigger; `preventDefault` keeps it where it is. */
  onCloseAutoFocus?: (event: Event) => void
}

function RowContent({ item }: { item: DropdownItem }) {
  return (
    <>
      {item.icon && (
        <span className={styles.icon} aria-hidden="true">
          {item.icon}
        </span>
      )}
      <span className={styles.text}>
        {item.description ? (
          <>
            <span>{item.label}</span>
            <span className={styles.description}>{item.description}</span>
          </>
        ) : (
          item.label
        )}
      </span>
      {item.trailing && (
        <span className={styles.trailing} aria-hidden="true">
          {item.trailing}
        </span>
      )}
    </>
  )
}

function Row({ item, index }: { item: DropdownItem; index: number }) {
  const props = {
    className: [styles.item, item.destructive ? styles.destructive : ''].filter(Boolean).join(' '),
    'data-tone': item.destructive ? 'danger' : undefined,
    style: { '--i': index } as CSSProperties,
    disabled: item.disabled,
    ...(item.checked === undefined
      ? {}
      : {
          role: item.multiple ? 'menuitemcheckbox' : 'menuitemradio',
          'aria-checked': item.checked,
        }),
    onSelect: (event: Event) => {
      if (item.multiple) event.preventDefault()
      item.onSelect?.()
    },
    onFocus: item.onPreload,
    onPointerEnter: item.onPreload,
    onPointerDown: item.onPreload,
  }
  // A disabled row is never the link it is given: a browser follows an href whatever the menu says.
  return item.render && !item.disabled ? (
    <DropdownPrimitive.Item {...props} asChild>
      {cloneElement(item.render, undefined, <RowContent item={item} />)}
    </DropdownPrimitive.Item>
  ) : (
    <DropdownPrimitive.Item {...props}>
      <RowContent item={item} />
    </DropdownPrimitive.Item>
  )
}

function Submenu({ item, index }: { item: DropdownItem; index: number }) {
  return (
    <DropdownPrimitive.Sub>
      <DropdownPrimitive.SubTrigger
        className={styles.item}
        style={{ '--i': index } as CSSProperties}
        disabled={item.disabled}
      >
        <RowContent item={item} />
        <ChevronRight
          className={styles.subChevron}
          size={15}
          strokeWidth={1.8}
          aria-hidden="true"
        />
      </DropdownPrimitive.SubTrigger>
      <DropdownPrimitive.Portal>
        <DropdownPrimitive.SubContent
          className={`${styles.menu} ${styles.submenu}`}
          sideOffset={8}
          collisionPadding={12}
          loop
        >
          {item.hint && (
            <DropdownPrimitive.Label className={styles.hint}>{item.hint}</DropdownPrimitive.Label>
          )}
          {item.items!.map((child, childIndex) =>
            child.items ? (
              <Submenu key={child.label} item={child} index={childIndex} />
            ) : (
              <Row key={child.label} item={child} index={childIndex} />
            ),
          )}
        </DropdownPrimitive.SubContent>
      </DropdownPrimitive.Portal>
    </DropdownPrimitive.Sub>
  )
}

type Highlight = { top: number; height: number; danger: boolean; glide: boolean }

/** A new trigger label rises in while the old one leaves, and the trigger width springs to the measured text instead of snapping. */
function TriggerLabel({ text }: { text: string }) {
  const reduced = useReducedMotion()
  const measure = useRef<HTMLSpanElement>(null)
  const measured = useRef<string | null>(null)
  const [size, setSize] = useState<{ width: number | 'auto'; animate: boolean }>({
    width: 'auto',
    animate: false,
  })
  useLayoutEffect(() => {
    const node = measure.current
    if (!node) return
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return
      const current = node.textContent
      // Only a text change morphs; the first measure and font swaps settle instantly.
      const animate = measured.current !== null && measured.current !== current
      measured.current = current
      setSize({
        width: Math.ceil(entry.borderBoxSize?.[0]?.inlineSize ?? node.offsetWidth),
        animate,
      })
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  return (
    <motion.span
      className={styles.label}
      initial={false}
      animate={{ width: size.width }}
      transition={size.animate && !reduced ? motionTokens.spring.morph : { duration: 0 }}
    >
      <span ref={measure} className={styles.labelMeasure} aria-hidden="true">
        {text}
      </span>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={text}
          className={styles.labelText}
          initial={
            reduced
              ? false
              : { opacity: 0, y: '0.3em', filter: `blur(${motionTokens.blur.soft}px)` }
          }
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          exit={
            reduced
              ? { opacity: 0, transition: { duration: 0 } }
              : {
                  opacity: 0,
                  y: '-0.3em',
                  filter: `blur(${motionTokens.blur.subtle}px)`,
                  transition: {
                    duration: motionTokens.duration.fast,
                    ease: [...motionTokens.ease.standard],
                  },
                }
          }
          transition={{
            duration: motionTokens.duration.standard,
            ease: [...motionTokens.ease.enter],
          }}
        >
          {text}
        </motion.span>
      </AnimatePresence>
    </motion.span>
  )
}

export function DropdownMenu({
  label,
  items,
  icon,
  iconOnly = false,
  trigger,
  dir,
  align = 'end',
  open: controlled,
  onOpenChange,
  onCloseAutoFocus,
}: DropdownMenuProps) {
  const reduced = useReducedMotion()
  const [highlight, setHighlight] = useState<Highlight | null>(null)
  const pointer = useRef(false)
  const clearTimer = useRef(0)
  useEffect(() => () => window.clearTimeout(clearTimer.current), [])
  // Radix focuses the highlighted item (pointer or keyboard) and the content when the pointer leaves an item.
  function onMenuFocus(event: FocusEvent<HTMLDivElement>) {
    const item =
      event.target instanceof HTMLElement
        ? event.target.closest<HTMLElement>('[role="menuitem"]')
        : null
    // A submenu's rows bubble here through its portal; the highlight belongs to this menu's own rows.
    if (item && item.closest('[role="menu"]') !== event.currentTarget) return
    window.clearTimeout(clearTimer.current)
    if (!item) {
      // A short grace period keeps the highlight gliding across separators and item gaps.
      clearTimer.current = window.setTimeout(() => setHighlight(null), pointer.current ? 70 : 0)
      return
    }
    const next = {
      top: item.offsetTop,
      height: item.offsetHeight,
      danger: item.dataset.tone === 'danger',
    }
    const glide = pointer.current
    setHighlight((current) => ({ ...next, glide: glide && current !== null }))
  }
  return (
    <DropdownPrimitive.Root
      dir={dir}
      open={controlled}
      onOpenChange={(open) => {
        if (open) {
          window.clearTimeout(clearTimer.current)
          setHighlight(null)
        }
        onOpenChange?.(open)
      }}
    >
      {trigger ? (
        <DropdownPrimitive.Trigger asChild>{trigger}</DropdownPrimitive.Trigger>
      ) : iconOnly ? (
        <DropdownPrimitive.Trigger
          className={`${styles.trigger} ${styles.iconOnly}`}
          type="button"
          aria-label={label}
        >
          <span className={styles.triggerIcon} aria-hidden="true">
            {icon}
          </span>
        </DropdownPrimitive.Trigger>
      ) : (
        <DropdownPrimitive.Trigger className={styles.trigger} type="button">
          {icon && (
            <span className={styles.triggerIcon} aria-hidden="true">
              {icon}
            </span>
          )}
          <TriggerLabel text={label} />
          <ChevronDown className={styles.chevron} size={15} strokeWidth={1.8} aria-hidden="true" />
        </DropdownPrimitive.Trigger>
      )}
      <DropdownPrimitive.Portal>
        <DropdownPrimitive.Content
          className={styles.menu}
          sideOffset={6}
          align={align}
          collisionPadding={12}
          loop
          onCloseAutoFocus={onCloseAutoFocus}
          onFocus={onMenuFocus}
          onPointerMoveCapture={() => {
            pointer.current = true
          }}
          onKeyDownCapture={() => {
            pointer.current = false
          }}
        >
          {/* One highlight glides between items for the pointer and jumps instantly for the keyboard. */}
          <motion.span
            className={styles.highlight}
            data-tone={highlight?.danger ? 'danger' : undefined}
            aria-hidden="true"
            initial={false}
            animate={
              highlight
                ? { y: highlight.top, height: highlight.height, opacity: 1 }
                : { opacity: 0 }
            }
            transition={{
              default: highlight?.glide && !reduced ? motionTokens.spring.snappy : { duration: 0 },
              opacity: { duration: reduced ? 0 : 0.08 },
            }}
          />
          {items.map((item, index) => (
            <Fragment key={item.label}>
              {item.separatorBefore && <DropdownPrimitive.Separator className={styles.separator} />}
              {item.items ? (
                <Submenu item={item} index={index} />
              ) : (
                <Row item={item} index={index} />
              )}
            </Fragment>
          ))}
        </DropdownPrimitive.Content>
      </DropdownPrimitive.Portal>
    </DropdownPrimitive.Root>
  )
}

export default DropdownMenu
