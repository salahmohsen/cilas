import type {} from '@vitest/browser-playwright'
import { cdp } from 'vitest/browser'

const frameOffset = () => {
  const frame = window.frameElement?.getBoundingClientRect()
  return {
    x: frame?.left ?? 0,
    y: frame?.top ?? 0,
    scale: frame ? frame.width / window.innerWidth : 1,
  }
}

type Point = { x: number; y: number }

const send = (
  type: 'mousePressed' | 'mouseMoved' | 'mouseReleased',
  { x, y }: Point,
  at?: number,
) => {
  const offset = frameOffset()
  return cdp().send('Input.dispatchMouseEvent', {
    type,
    x: x * offset.scale + offset.x,
    y: y * offset.scale + offset.y,
    // WARNING: a move that names no button makes Chrome drop the pointer capture of a held drag.
    button: 'left',
    buttons: type === 'mouseReleased' ? 0 : 1,
    clickCount: type === 'mouseMoved' ? 0 : 1,
    ...(at === undefined ? {} : { timestamp: at / 1000 }),
  })
}

export const centerOf = (element: Element) => {
  const rect = element.getBoundingClientRect()
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
}

/** `at` dates the event in epoch ms, so a gesture's speed does not depend on how busy the machine is. */
export const mouse = {
  down: (point: Point, at?: number) => send('mousePressed', point, at),
  move: (point: Point, at?: number) => send('mouseMoved', point, at),
  up: (point: Point, at?: number) => send('mouseReleased', point, at),
}

/**
 * Lets go of the mouse and moves it off the page. The pointer is the tab's, not
 * the test's: where an earlier test or file left it, it would hover (and
 * darken) whatever the next test draws there.
 */
export const parkPointer = async () => {
  for (const type of ['mouseReleased', 'mouseMoved'] as const)
    await cdp().send('Input.dispatchMouseEvent', { type, x: -1, y: -1, button: 'none', buttons: 0 })
}

export const visibleCenterOf = (element: Element) => {
  let { left, right, top, bottom } = element.getBoundingClientRect()
  right = Math.min(right, window.innerWidth)
  bottom = Math.min(bottom, window.innerHeight)
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    const { overflowY, overflowX } = getComputedStyle(parent)
    if (overflowY === 'visible' && overflowX === 'visible') continue
    const clip = parent.getBoundingClientRect()
    left = Math.max(left, clip.left)
    right = Math.min(right, clip.right)
    top = Math.max(top, clip.top)
    bottom = Math.min(bottom, clip.bottom)
  }
  return { x: (left + right) / 2, y: (Math.max(top, 0) + bottom) / 2 }
}

const sendTouch = (type: 'touchStart' | 'touchMove' | 'touchEnd', point?: Point) => {
  const offset = frameOffset()
  return cdp().send('Input.dispatchTouchEvent', {
    type,
    touchPoints: point
      ? [{ x: point.x * offset.scale + offset.x, y: point.y * offset.scale + offset.y, id: 1 }]
      : [],
  })
}

/** Real touches, so the browser may pan and cancel the pointer as it would on a phone. */
export const touch = {
  start: (point: Point) => sendTouch('touchStart', point),
  move: (point: Point) => sendTouch('touchMove', point),
  end: () => sendTouch('touchEnd'),
}
