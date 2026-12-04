'use client'

import { useRef, type PointerEvent } from 'react'

import { band, project, velocityOf } from '@/components/arc/resizable-panels/gesture'

import { useFold } from './fold-state'

type Widths = { folded: number; open: number }

type Drag = {
  pointer: number
  startX: number
  startWidth: number
  /** 1 when the pointer moves right to widen the rail, -1 on a right-to-left page. */
  direction: 1 | -1
  widths: Widths
  moved: boolean
  /** The press stopped a spring, which must go on once the press ends. */
  stopped: boolean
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

/** The fold progress at a rail width: 0 at the open width, 1 at the folded one. */
const progressAt = (width: number, { folded, open }: Widths) => (open - width) / (open - folded)

/**
 * Drags the rail edge 1:1 between its two widths, with Arc ResizablePanels'
 * resistance and flick. It has no free width: letting go springs to an end,
 * with the pointer's velocity, and folds or unfolds as a click and the fold key
 * do.
 */
export function useRailDrag() {
  const { folded, progress, drag: takeOver, release } = useFold()
  const drag = useRef<Drag | null>(null)
  const dragged = useRef(false)

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    dragged.current = false
    const rail = event.currentTarget.closest<HTMLElement>('[data-portal-rail]')
    if (!rail || drag.current || event.button !== 0) return
    const stopped = progress.isAnimating()
    progress.stop()
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = {
      pointer: event.pointerId,
      startX: event.clientX,
      startWidth: rail.getBoundingClientRect().width,
      direction: getComputedStyle(rail).direction === 'rtl' ? -1 : 1,
      widths: widthsOf(rail),
      moved: false,
      stopped,
      samples: [[event.timeStamp, event.clientX]],
    }
  }

  const widthAt = (current: Drag, x: number) =>
    current.startWidth + (x - current.startX) * current.direction

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const current = drag.current
    if (!current || current.pointer !== event.pointerId) return
    if (!current.moved) {
      if (Math.abs(event.clientX - current.startX) < 2) return
      current.moved = dragged.current = true
      takeOver()
    }
    const { widths } = current
    const width = band(widthAt(current, event.clientX), widths.folded, widths.open)
    progress.set(progressAt(width, widths))
    current.samples.push([event.timeStamp, event.clientX])
    if (current.samples.length > 16) current.samples.shift()
  }

  /** Ends the press. True when the pointer never moved, so the press is a click. */
  const finish = (event: PointerEvent<HTMLElement>, cancelled: boolean): boolean => {
    const current = drag.current
    if (!current || current.pointer !== event.pointerId) return false
    drag.current = null
    const { widths, direction } = current
    if (!current.moved) {
      if (current.stopped) release(folded)
      return !cancelled
    }
    const velocity = cancelled ? 0 : velocityOf(current.samples, event.timeStamp) * direction
    const next = cancelled ? folded : snapsFolded(widthAt(current, event.clientX), velocity, widths)
    release(next, -velocity / (widths.open - widths.folded))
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
      onLostPointerCapture: (event: PointerEvent<HTMLElement>) => {
        finish(event, true)
      },
    }),
    /** True for the click that a browser sends after a drag. A keyboard click is never one. */
    endsDrag: (detail: number) => detail > 0 && dragged.current,
  }
}
