'use client'

import { useId } from 'react'

import {
  FaceGradient,
  points,
  polar,
  pose,
  RisoGrainFilter,
  shade,
  type Point,
  type Pose,
} from './primitives'
import styles from './offerings-art.module.css'

const CREAM = '#faf7ee'
/** The emblem's centre: a square two cells wide, with a round of the same width set in it. */
const CENTER: Point = [200, 158]
const CELL = 80
/** The bite the notched square gives up to the quarter arch. */
const BITE = 48
/** How far out the crop marks stand from the emblem's corners. */
const CROP = 16

const [CX, CY] = CENTER
const LEFT = CX - CELL
const RIGHT = CX + CELL
const TOP = CY - CELL

/** Points along a circle about the centre, `from` to `to` degrees clockwise from the right. */
const arc = (r: number, from: number, to: number) =>
  Array.from({ length: 13 }, (_, i) => polar(CENTER, r, from + ((to - from) * i) / 12))

/**
 * Four craft pieces, laid down in this order. Each is a slab: a cast shadow, a
 * dark edge, and a face lit from the top left. At rest each lies pushed out
 * from the centre and turned a little, as if just cut and set on the table.
 */
const PIECES: Array<{
  ink: readonly [string, string]
  d: string
  glint: readonly Point[]
  origin: Point
  rest: Pose
  delay: number
}> = [
  {
    // Terracotta half round, the emblem's lower half.
    ink: ['#ef6a3c', '#c23c15'],
    d: `M${LEFT} ${CY}A${CELL} ${CELL} 0 0 0 ${RIGHT} ${CY}Z`,
    glint: [...arc(CELL, 160, 180), [RIGHT, CY]],
    origin: [CX, CY + 34],
    rest: { x: 6, y: 18, rotate: -5, scale: 1.02 },
    delay: 0,
  },
  {
    // Charcoal square, notched where the quarter arch sits.
    ink: ['#3a3c2c', '#141510'],
    d: `M${LEFT} ${TOP}H${CX}V${CY - BITE}A${BITE} ${BITE} 0 0 0 ${CX - BITE} ${CY}H${LEFT}Z`,
    glint: [
      [LEFT, CY],
      [LEFT, TOP],
      [CX, TOP],
    ],
    origin: [CX - 45, CY - 45],
    rest: { x: -14, y: -16, rotate: -7, scale: 1.02 },
    delay: 30,
  },
  {
    // Forest olive wedge, the upper right quarter of the round.
    ink: ['#4d5429', '#2a2e16'],
    d: `M${CX} ${CY}V${TOP}A${CELL} ${CELL} 0 0 1 ${RIGHT} ${CY}Z`,
    glint: [[CX, CY], ...arc(CELL, 270, 300)],
    origin: [CX + 34, CY - 34],
    rest: { x: 16, y: -10, rotate: 6, scale: 1.02 },
    delay: 50,
  },
  {
    // Cream quarter arch, in the notch.
    ink: ['#fffdf6', '#e6dfc9'],
    d: `M${CX} ${CY}H${CX - BITE}A${BITE} ${BITE} 0 0 1 ${CX} ${CY - BITE}Z`,
    glint: arc(BITE, 180, 270),
    origin: [CX - 20, CY - 20],
    rest: { x: -18, y: 12, rotate: 10, scale: 1.02 },
    delay: 70,
  },
]

/** Crop marks at the emblem's four corners, as on a cutting sheet. */
const CROPS = [-1, 1].flatMap((sx) =>
  [-1, 1].map((sy) => {
    const corner: Point = [CX + sx * (CELL + CROP), CY + sy * (CELL + CROP)]
    return points([[corner[0], corner[1] - sy * 12], corner, [corner[0] - sx * 12, corner[1]]])
  }),
)

/**
 * Short courses and workshops: four craft pieces on an olive table, a notched
 * square, a quarter arch, a wedge and a half round, each pushed out and turned
 * as if just cut. On hover they slide in and lock into one emblem, a square
 * with a round set in it, and their shadows tighten.
 */
export function WorkshopsArt() {
  const id = useId()
  return (
    <div className={`${styles.field} ${styles.olive}`}>
      <svg
        className={styles.heightSized}
        style={{ aspectRatio: '400 / 330' }}
        viewBox="0 0 400 330"
      >
        <defs>
          <RisoGrainFilter id={`${id}grain`} />
          {PIECES.map(({ ink: [from, to] }, i) => (
            <FaceGradient direction="diagonal" from={from} id={`${id}ink${i}`} key={i} to={to} />
          ))}
        </defs>
        <g
          fill="none"
          stroke={CREAM}
          strokeOpacity="0.45"
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
        >
          {CROPS.map((crop) => (
            <polyline key={crop} points={crop} />
          ))}
        </g>

        {PIECES.map(({ d, origin, rest, delay }, i) => (
          <g className={styles.pose} key={i} style={pose(rest, {}, { origin, delay })}>
            <g className={styles.pose} style={pose({ x: 10, y: 12 }, { x: 4, y: 5 }, { delay })}>
              <path d={d} fill="#2b2e18" opacity="0.38" />
            </g>
          </g>
        ))}

        {PIECES.map(({ ink, d, glint, origin, rest, delay }, i) => (
          <g className={styles.pose} key={i} style={pose(rest, {}, { origin, delay })}>
            <g filter={`url(#${id}grain)`}>
              <path d={d} fill={shade(ink[1], 0.5)} transform="translate(3 3)" />
              <path d={d} fill={`url(#${id}ink${i})`} />
            </g>
            <polyline
              fill="none"
              points={points(glint)}
              stroke="#ffffff"
              strokeLinejoin="round"
              strokeOpacity="0.9"
              strokeWidth="1"
            />
          </g>
        ))}
      </svg>
    </div>
  )
}
