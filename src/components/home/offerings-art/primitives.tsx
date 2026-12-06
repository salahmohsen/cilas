'use client'

import { useEffect, useId, useState, type CSSProperties, type RefObject } from 'react'

/**
 * What the four offering artworks share: the film grain over each card, the
 * riso speckle on each form, the box drawing and its light, and the card hover.
 * Every form is lit from the top left: the top face is the brightest, the front
 * face runs from lit to deep, the side is the darkest, and a thin glint sits on
 * the front-top and top-right edges, outside the speckle so it stays clean.
 */

export type Point = readonly [number, number]

export const add = (a: Point, b: Point): Point => [a[0] + b[0], a[1] + b[1]]

const round = (n: number) => Math.round(n * 100) / 100

/**
 * The point `radius` from `center` at `degrees` clockwise from the right, as
 * the screen draws it. Rounded, so the server and the browser print the same
 * numbers whatever their floating point.
 */
export function polar(center: Point, radius: number, degrees: number): Point {
  const a = (degrees * Math.PI) / 180
  return [round(center[0] + radius * Math.cos(a)), round(center[1] + radius * Math.sin(a))]
}

/** A polygon's or polyline's `points`, rounded so the server markup stays small. */
export const points = (pts: readonly Point[]) =>
  pts.map(([x, y]) => `${round(x)},${round(y)}`).join(' ')

/**
 * A box drawn from its top front corner: `across` runs along the front face,
 * `back` recedes from the viewer, and the box drops `height` from its top.
 */
export function isoBoxFaces(corner: Point, across: Point, back: Point, height: number) {
  const down = (p: Point): Point => [p[0], p[1] + height]
  const frontEnd = add(corner, across)
  const backEnd = add(frontEnd, back)
  const backStart = add(corner, back)
  return {
    top: [corner, frontEnd, backEnd, backStart],
    front: [corner, frontEnd, down(frontEnd), down(corner)],
    side: [frontEnd, backEnd, down(backEnd), down(frontEnd)],
    glint: [corner, frontEnd, backEnd],
    footprint: [down(corner), down(frontEnd), down(backEnd), down(backStart)],
  } as const
}

const channels = (hex: string) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16))
const toHex = (rgb: number[]) =>
  `#${rgb
    .map((v) =>
      Math.round(Math.min(255, Math.max(0, v)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`

/** A color with each channel scaled by `factor` (below 1 darkens). */
export const shade = (hex: string, factor: number) => toHex(channels(hex).map((v) => v * factor))

const DIRECTIONS = {
  /** Top to bottom, for flat faces and bars. */
  down: { x2: 0, y2: 1 },
  /** Top left to bottom right, for tall faces turned to the light. */
  diagonal: { x2: 1, y2: 1 },
} as const

export function FaceGradient({
  id,
  from,
  to,
  direction,
}: {
  id: string
  from: string
  to: string
  direction: keyof typeof DIRECTIONS
}) {
  return (
    <linearGradient id={id} x1="0" y1="0" {...DIRECTIONS[direction]}>
      <stop offset="0" stopColor={from} />
      <stop offset="1" stopColor={to} />
    </linearGradient>
  )
}

/**
 * Riso speckle: fractal noise in gray jitters each channel by about
 * ±amount/2 around the shape's own color, then the result is cut back to the
 * shape. Put it on the moving group, so the speckle moves with the form.
 */
export function RisoGrainFilter({ id, amount = 0.6 }: { id: string; amount?: number }) {
  return (
    <filter colorInterpolationFilters="sRGB" height="100%" id={id} width="100%" x="0" y="0">
      <feTurbulence
        baseFrequency="0.9"
        numOctaves="2"
        result="turbulence"
        stitchTiles="stitch"
        type="fractalNoise"
      />
      <feColorMatrix
        in="turbulence"
        result="noise"
        type="matrix"
        values="0.33 0.33 0.33 0 0  0.33 0.33 0.33 0 0  0.33 0.33 0.33 0 0  0 0 0 0 1"
      />
      <feComposite
        in="SourceGraphic"
        in2="noise"
        k1="0"
        k2="1"
        k3={amount}
        k4={-amount / 2}
        operator="arithmetic"
        result="speckled"
      />
      <feComposite in="speckled" in2="SourceGraphic" operator="in" />
    </filter>
  )
}

/**
 * Film grain over the whole card: black specks blended over the field. It has
 * no viewBox, so the grain is one screen pixel at every card size.
 */
export function CardNoise() {
  const id = `${useId()}noise`
  return (
    <svg
      aria-hidden
      className="pointer-events-none absolute inset-0 z-99 overflow-hidden opacity-75 mix-blend-overlay"
      height="100%"
      preserveAspectRatio="none"
      width="100%"
    >
      <filter id={id}>
        <feTurbulence baseFrequency="1" numOctaves="1" stitchTiles="stitch" type="turbulence" />
        <feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.8 0" />
      </filter>
      <rect filter={`url(#${id})`} height="100%" width="100%" />
    </svg>
  )
}

/** Where a part sits: offset in viewBox units, turn in degrees, scale (one or per axis), opacity. */
export type Pose = {
  x?: number
  y?: number
  rotate?: number
  scale?: number | readonly [number, number]
  opacity?: number
}

const poseVariables = (
  name: 'rest' | 'hover',
  { x = 0, y = 0, rotate = 0, scale = 1, opacity = 1 }: Pose,
) => ({
  [`--${name}-translate`]: `${x}px ${y}px`,
  [`--${name}-rotate`]: `${rotate}deg`,
  [`--${name}-scale`]: typeof scale === 'number' ? `${scale}` : scale.join(' '),
  [`--${name}-opacity`]: `${opacity}`,
})

/**
 * The style for a `.pose` part: where it rests, where the card's hover takes
 * it, and the viewBox point it turns and scales about. CSS runs it both ways,
 * and `delay` holds only on the way in, so every part leaves at once.
 */
export function pose(
  rest: Pose,
  hover: Pose,
  {
    origin = [0, 0],
    delay = 0,
    duration = 600,
  }: { origin?: Point; delay?: number; duration?: number } = {},
) {
  return {
    ...poseVariables('rest', rest),
    ...poseVariables('hover', hover),
    '--origin': `${origin[0]}px ${origin[1]}px`,
    '--delay': `${delay}ms`,
    '--duration': `${duration}ms`,
  } as CSSProperties
}

/**
 * Whether the pointer is on the card that holds `ref`. It listens on the card's
 * link, so the title and the description start the artwork too.
 */
export function useCardHover(ref: RefObject<Element | null>) {
  const [hovered, setHovered] = useState(false)
  useEffect(() => {
    const card = ref.current?.closest('a')
    if (!card) return
    const enter = () => setHovered(true)
    const leave = () => setHovered(false)
    card.addEventListener('pointerenter', enter)
    card.addEventListener('pointerleave', leave)
    return () => {
      card.removeEventListener('pointerenter', enter)
      card.removeEventListener('pointerleave', leave)
    }
  }, [ref])
  return hovered
}
