'use client'

import * as DialogPrimitive from '@radix-ui/react-dialog'
import { createContext, useCallback, useContext, useLayoutEffect, useRef, useState } from 'react'
import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import type { Transition } from 'motion/react'
import { X } from 'lucide-react'
import { motionTokens } from '../lib/motion-tokens'
import { ScrollArea } from '../scroll-area/scroll-area'
import { ToastLayer, fromToast } from '../toast-stack/toast-stack'
import styles from './dialog.module.css'

/** Mirrors the open state so the content can stay mounted while it animates out, and retarget mid-flight if it is reopened or closed early. */
const OpenContext = createContext<boolean | null>(null)

export function Dialog({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  ...props
}: ComponentPropsWithoutRef<typeof DialogPrimitive.Root>) {
  const [uncontrolled, setUncontrolled] = useState(defaultOpen)
  const open = openProp ?? uncontrolled
  const setOpen = useCallback(
    (next: boolean) => {
      if (openProp === undefined) setUncontrolled(next)
      onOpenChange?.(next)
    },
    [openProp, onOpenChange],
  )
  return (
    <OpenContext.Provider value={open}>
      <DialogPrimitive.Root {...props} open={open} onOpenChange={setOpen} />
    </OpenContext.Provider>
  )
}

export const DialogTrigger = DialogPrimitive.Trigger
export const DialogClose = DialogPrimitive.Close

export interface DialogContentProps extends ComponentPropsWithoutRef<
  typeof DialogPrimitive.Content
> {
  title: string
  description?: string
  /** No title bar: the title and description stay as the dialog's accessible name and description, hidden from view, and the close button floats in the start corner. */
  bare?: boolean
  /** False when the children provide their own surface and close action. Keeps the accessible title, overlay, and modal behavior. */
  chrome?: boolean
  /** The close button's accessible name, for a translated interface. */
  closeLabel?: string
  /** Classes for the body around the children, for a dialog that lays out its own scrolling. Not used when `chrome` is false. */
  bodyClassName?: string
  children: ReactNode
}

const fade: Transition = { duration: motionTokens.duration.instant }
const leave: Transition = {
  duration: motionTokens.duration.fast,
  ease: [...motionTokens.ease.standard],
}

/** When the title or description changes while open, the new copy rises in and the old copy leaves upward. */
function SwapText({ text }: { text: string }) {
  const reduced = useReducedMotion()
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.span
        key={text}
        className={styles.swap}
        initial={
          reduced ? false : { opacity: 0, y: '0.3em', filter: `blur(${motionTokens.blur.soft}px)` }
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
  )
}

export function DialogContent({
  title,
  description,
  bare = false,
  chrome = true,
  closeLabel = 'Close dialog',
  bodyClassName,
  children,
  className,
  onPointerDownOutside,
  onEscapeKeyDown,
  ...props
}: DialogContentProps) {
  const open = useContext(OpenContext)
  const reduced = useReducedMotion()
  // When the open state last changed. Radix waits for the click before treating a press as outside, and a press on the trigger
  // while the dialog leaves reopens it first, so that press must not close it again.
  const change = useRef({ open, at: 0 })
  useLayoutEffect(() => {
    change.current = { open, at: performance.now() }
  }, [open])
  const pressOutside: DialogContentProps['onPointerDownOutside'] = (event) => {
    onPointerDownOutside?.(event)
    if (
      open !== null &&
      (!change.current.open || event.detail.originalEvent.timeStamp < change.current.at)
    )
      event.preventDefault()
  }
  const escape: DialogContentProps['onEscapeKeyDown'] = (event) => {
    onEscapeKeyDown?.(event)
    if (fromToast(event)) event.preventDefault()
  }
  const bodyClasses = [styles.body, bodyClassName].filter(Boolean).join(' ')
  const classes = [styles.content, !chrome && styles.chromeless, className]
    .filter(Boolean)
    .join(' ')
  const close = (
    <DialogPrimitive.Close
      className={bare ? styles.floatingClose : styles.close}
      aria-label={closeLabel}
    >
      <X size={bare ? 20 : 16} strokeWidth={1.75} aria-hidden="true" />
    </DialogPrimitive.Close>
  )
  const inner =
    bare || !chrome ? (
      <>
        <DialogPrimitive.Title className={styles.hidden}>{title}</DialogPrimitive.Title>
        {description ? (
          <DialogPrimitive.Description className={styles.hidden}>
            {description}
          </DialogPrimitive.Description>
        ) : null}
        {chrome ? <div className={bodyClasses}>{children}</div> : children}
      </>
    ) : (
      <>
        <div className={styles.header}>
          <div>
            <DialogPrimitive.Title className={styles.title}>
              <SwapText text={title} />
            </DialogPrimitive.Title>
            {description ? (
              <DialogPrimitive.Description className={styles.description}>
                <SwapText text={description} />
              </DialogPrimitive.Description>
            ) : null}
          </div>
          {close}
        </div>
        <div className={bodyClasses}>{children}</div>
      </>
    )
  const surface = (
    <>
      {bare && chrome && close}
      <ScrollArea
        className={styles.scrollArea}
        fade={0}
        orientation="both"
        viewportClassName={styles.viewport}
        viewportTabIndex={bare && chrome ? 0 : -1}
        scrollLabel={title}
      >
        {inner}
      </ScrollArea>
      <ToastLayer />
    </>
  )
  // Under a bare Radix root the open state is unknown here, so CSS keyframes keyed off data-state animate the layers instead.
  if (open === null)
    return (
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className={`${styles.overlay} ${styles.keyframes}`} />
        <DialogPrimitive.Content
          {...props}
          onPointerDownOutside={pressOutside}
          onEscapeKeyDown={escape}
          className={`${classes} ${styles.keyframes}`}
        >
          {surface}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    )
  // The overlay fades while the dialog rises 8px and scales up on a spring. Closing is shorter and quieter, and starts from wherever the entrance is.
  return (
    <AnimatePresence>
      {open && (
        <DialogPrimitive.Portal key="dialog" forceMount>
          <DialogPrimitive.Overlay asChild forceMount>
            <motion.div
              className={styles.overlay}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: reduced ? fade : leave }}
              transition={
                reduced
                  ? fade
                  : { duration: motionTokens.duration.standard, ease: [...motionTokens.ease.enter] }
              }
            />
          </DialogPrimitive.Overlay>
          <DialogPrimitive.Content
            {...props}
            onPointerDownOutside={pressOutside}
            onEscapeKeyDown={escape}
            asChild
            forceMount
          >
            <motion.div
              className={classes}
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={
                reduced
                  ? { opacity: 0, transition: fade }
                  : { opacity: 0, y: 4, scale: 0.98, transition: leave }
              }
              transition={
                reduced
                  ? fade
                  : {
                      default: motionTokens.spring.smooth,
                      opacity: {
                        duration: motionTokens.duration.fast,
                        ease: [...motionTokens.ease.enter],
                      },
                    }
              }
            >
              {surface}
            </motion.div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      )}
    </AnimatePresence>
  )
}
