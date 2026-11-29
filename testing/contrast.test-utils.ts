const paint = (layers: string[]) => {
  const context = new OffscreenCanvas(1, 1).getContext('2d')!
  for (const colour of layers) {
    context.fillStyle = colour
    context.fillRect(0, 0, 1, 1)
  }
  return [...context.getImageData(0, 0, 1, 1).data.slice(0, 3)]
}

const luminance = (rgb: number[]) => {
  const [r, g, b] = rgb.map((channel) => {
    const value = channel / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}

/**
 * WCAG contrast of an element's text against its own background, as the browser
 * paints them. `under` is what shows through a translucent background.
 */
export const contrastOf = (element: Element, under = 'white') => {
  const { color, backgroundColor } = getComputedStyle(element)
  const background = [under, backgroundColor]
  const [light, dark] = [
    luminance(paint([...background, color])),
    luminance(paint(background)),
  ].sort((a, b) => b - a)
  return (light! + 0.05) / (dark! + 0.05)
}
