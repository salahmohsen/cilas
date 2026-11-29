'use client'

import { animate, type AnimationPlaybackControls } from 'motion/react'
import { useEffect, useRef, type PointerEvent } from 'react'
import { flushSync } from 'react-dom'

import { motionTokens } from '@/components/arc/motion-tokens'
import { band, project, velocityOf } from '@/components/arc/resizable-panels/gesture'

import { useFold } from './fold-state'

type Widths = { folded: number; open: number }

type Drag = {
  pointer: number
  startX: number
  startWidth: number
  /** 1 when the pointer moves right to widen the rail, -1 on a right-to-left page. */
  direction: 1 | -1
  rail: HTMLElement
  shell: HTMLElement
  widths: Widths
  moved: boolean
  samples: [number, number][]
}

/** The rail's two widths in px, from the custom properties that also size it in CSS. */
const widthsOf = (rail: HTMLElement): Widths => {
  const style = getComputedStyle(rail)
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize)
  const px = (name: string) => parseFloat(style.getPropertyValue(name)) * rem
  return { folded: px('--rail-folded'), open: px('--rail-open') }
}

/** Where the rail snaps from `width`, moving at `velocity` px per second toward open: a flick carries it past the midpoint. */
const snapsFolded = (width: number, velocity: number, { folded, open }: Widths) =>
  width + project(velocity) < (folded + open) / 2

/** Sets the one fold progress that the rail's width and the covers' corners follow (shell.module.css). */
const hand = (shell: HTMLElement, width: number, { folded, open }: Widths) => {
  shell.dataset.sizing = ''
  shell.style.setProperty('--rail-fold', String((open - width) / (open - folded)))
}

/** Gives the progress back to CSS. The reflow keeps the CSS transition from running from the hand-set value. */
const release = (shell: HTMLElement) => {
  shell.style.removeProperty('--rail-fold')
  void shell.offsetWidth
  delete shell.dataset.sizing
}

/**
 * Drags the rail edge 1:1 between its two widths, with Arc ResizablePanels'
 * resistance, flick and spring. It has no free width: letting go folds or
 * unfolds through the same `toggle` as a click and the fold key.
 */
export function useRailDrag() {
  const { folded, toggle } = useFold()
  const drag = useRef<Drag | null>(null)
  const spring = useRef<AnimationPlaybackControls | null>(null)
  const dragged = useRef(false)

  useEffect(() => () => spring.current?.stop(), [])

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    dragged.current = false
    const rail = event.currentTarget.closest<HTMLElement>('[data-portal-rail]')
    const shell = rail?.closest<HTMLElement>('[data-portal-shell]')
    if (!rail || !shell || drag.current || event.button !== 0) return
    spring.current?.stop()
    event.currentTarget.setPointerCapture(event.pointerId)
    const startWidth = rail.getBoundingClientRect().width
    const widths = widthsOf(rail)
    hand(shell, startWidth, widths)
    drag.current = {
      pointer: event.pointerId,
      startX: event.clientX,
      startWidth,
      direction: getComputedStyle(rail).direction === 'rtl' ? -1 : 1,
      rail,
      shell,
      widths,
      moved: false,
      samples: [[event.timeStamp, event.clientX]],
    }
  }

  const widthAt = (current: Drag, x: number) =>
    current.startWidth + (x - current.startX) * current.direction

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const current = drag.current
    if (!current || current.pointer !== event.pointerId) return
    if (!current.moved && Math.abs(event.clientX - current.startX) < 2) return
    current.moved = dragged.current = true
    const { folded: lo, open: hi } = current.widths
    hand(current.shell, band(widthAt(current, event.clientX), lo, hi), current.widths)
    current.samples.push([event.timeStamp, event.clientX])
    if (current.samples.length > 16) current.samples.shift()
  }

  /** Ends the press. True when the pointer never moved, so the press is a click. */
  const finish = (event: PointerEvent<HTMLElement>, cancelled: boolean): boolean => {
    const current = drag.current
    if (!current || current.pointer !== event.pointerId) return false
    drag.current = null
    const { rail, shell, widths, direction } = current
    if (!current.moved) {
      release(shell)
      return !cancelled
    }
    const velocity = cancelled ? 0 : velocityOf(current.samples, event.timeStamp) * direction
    const next = cancelled ? folded : snapsFolded(widthAt(current, event.clientX), velocity, widths)
    // WARNING: flush the new state into the DOM before CSS takes the progress back.
    if (next !== folded) flushSync(toggle)
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      release(shell)
      return false
    }
    spring.current = animate(
      rail.getBoundingClientRect().width,
      next ? widths.folded : widths.open,
      {
        ...motionTokens.spring.smooth,
        velocity,
        onUpdate: (width) => hand(shell, width, widths),
        onComplete: () => release(shell),
      },
    )
    return false
  }

  return {
    handlers: (onPress?: () => void) => ({
      onPointerDown,
      onPointerMove,
      onPointerUp: (event: PointerEvent<HTMLElement>) => {
        if (finish(event, false)) onPress?.()
      },
      onPointerCancel: (event: PointerEvent<HTMLElement>) => {
        finish(event, true)
      },
    }),
    /** True for the click that a browser sends after a drag. A keyboard click is never one. */
    endsDrag: (detail: number) => detail > 0 && dragged.current,
  }
}
