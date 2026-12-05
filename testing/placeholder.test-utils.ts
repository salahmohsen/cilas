import { expect } from 'vitest'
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
