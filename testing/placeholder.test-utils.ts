import { expect } from 'vitest'
import { cdp } from 'vitest/browser'

/**
 * Makes the page match `(pointer: coarse)`, as a phone does, so fields take their touch
 * size (16px text, 44px controls). Returns the step that turns it off.
 */
export const asTouchScreen = async () => {
  await cdp().send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
  expect(matchMedia('(pointer: coarse)').matches).toBe(true)
  return async () => {
    await cdp().send('Emulation.setTouchEmulationEnabled', { enabled: false })
  }
}

const placeholderWidth = (field: HTMLTextAreaElement | HTMLInputElement) => {
  const style = getComputedStyle(field)
  const context = document.createElement('canvas').getContext('2d')!
  context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
  context.letterSpacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing
  return context.measureText(field.placeholder).width
}

/** Fails when a field's placeholder needs more than one line, so a one-line field cuts it. */
export const expectPlaceholderFits = (field: HTMLTextAreaElement | HTMLInputElement) => {
  const style = getComputedStyle(field)
  const room =
    field.clientWidth - parseFloat(style.paddingInlineStart) - parseFloat(style.paddingInlineEnd)
  expect(field.placeholder).not.toBe('')
  expect(placeholderWidth(field), `"${field.placeholder}" in ${room}px`).toBeLessThanOrEqual(room)
}
