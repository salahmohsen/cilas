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

const CREAM = '#f2efe6'
const GOLD = '#e8a838'
/** The line the half disc stands on. */
const FLOOR = 190
/** Inside the place where the square, the disc and the half disc all overprint, once in register. */
const FOCUS: Point = [176, 146]

const circle = ([cx, cy]: Point, r: number) =>
  `M${cx - r} ${cy}A${r} ${r} 0 1 0 ${cx + r} ${cy}A${r} ${r} 0 1 0 ${cx - r} ${cy}Z`

/** The lit quarter of a round plate's rim, from about eight o'clock round to twelve. */
const rimGlint = (center: Point, r: number) =>
  points(Array.from({ length: 19 }, (_, i) => polar(center, r, 185 + i * 4.7)))

const SQUARE = { x: 84, y: 52, size: 104 }
const DISC = { center: [224, 104] as Point, r: 78 }
const ARCH = { center: [160, FLOOR] as Point, r: 60 }
const SUN = { center: [292, 46] as Point, r: 24 }

/**
 * Four ink plates of one print, laid down in this order. Each is a slab: a
 * cast shadow, a dark edge, and a face lit from the top left. At rest each
 * sits a little out of register, the way a first proof does.
 */
const PLATES: Array<{
  ink: readonly [string, string]
  d: string
  glint: string
  origin: Point
  rest: Pose
  delay: number
}> = [
  {
    ink: ['#fbf9f2', '#e2ddcd'],
    d: `M${SQUARE.x} ${SQUARE.y}h${SQUARE.size}v${SQUARE.size}h${-SQUARE.size}Z`,
    glint: points([
      [SQUARE.x, SQUARE.y + SQUARE.size],
      [SQUARE.x, SQUARE.y],
      [SQUARE.x + SQUARE.size, SQUARE.y],
    ]),
    origin: [SQUARE.x + SQUARE.size / 2, SQUARE.y + SQUARE.size / 2],
    rest: { x: -6, y: -4, rotate: -4, scale: 1.02 },
    delay: 0,
  },
  {
    ink: ['#ff5a2e', '#d42a02'],
    d: `M${ARCH.center[0] - ARCH.r} ${FLOOR}A${ARCH.r} ${ARCH.r} 0 0 1 ${ARCH.center[0] + ARCH.r} ${FLOOR}Z`,
    glint: rimGlint(ARCH.center, ARCH.r),
    origin: [ARCH.center[0], FLOOR - ARCH.r / 2],
    rest: { x: 8, y: 5, rotate: 4, scale: 1.02 },
    delay: 40,
  },
  {
    ink: ['#4f86f5', '#1d4fd0'],
    d: circle(DISC.center, DISC.r),
    glint: rimGlint(DISC.center, DISC.r),
    origin: DISC.center,
    rest: { x: 7, y: -6, rotate: -3, scale: 1.02 },
    delay: 80,
  },
  {
    ink: ['#f5c062', '#d08f22'],
    d: circle(SUN.center, SUN.r),
    glint: rimGlint(SUN.center, SUN.r),
    origin: SUN.center,
    rest: { x: -6, y: 7, scale: 1.02 },
    delay: 120,
  },
]

/**
 * Labs: a print proof on obsidian. Four ink plates (a paper square, a cobalt
 * disc, a vermilion half disc and an ochre sun) overprint where they cross,
 * each a little out of register. On hover the plates press down and slide
 * into register, the place where three inks meet lights up gold, and a pulse
 * runs out from it.
 */
export function LabsArt() {
  const id = useId()
  const grain = `url(#${id}grain)`
  const clip = (name: string) => `url(#${id}${name})`
  return (
    <div className={`${styles.field} ${styles.obsidian}`}>
      <svg
        className={styles.heightSized}
        style={{ aspectRatio: '400 / 216' }}
        viewBox="0 0 400 216"
      >
        <defs>
          <RisoGrainFilter id={`${id}grain`} />
          {PLATES.map(({ ink: [from, to] }, i) => (
            <FaceGradient direction="diagonal" from={from} id={`${id}ink${i}`} key={i} to={to} />
          ))}
          <clipPath id={`${id}square`}>
            <path d={PLATES[0].d} />
          </clipPath>
          <clipPath id={`${id}arch`}>
            <path d={PLATES[1].d} />
          </clipPath>
        </defs>
        <g stroke={CREAM} vectorEffect="non-scaling-stroke">
          <line strokeOpacity="0.3" x1="-1000" x2="1400" y1={FLOOR} y2={FLOOR} />
          <g strokeOpacity="0.4">
            {Array.from({ length: 19 }, (_, i) => (
              <line
                key={i}
                x1={20 + i * 20}
                x2={20 + i * 20}
                y1={FLOOR + 4}
                y2={FLOOR + (i % 5 ? 8 : 12)}
              />
            ))}
          </g>
        </g>

        {/* An isolated group starts clear, so a plate keeps its own ink over
            the obsidian and multiplies only where it crosses another plate. */}
        <g style={{ isolation: 'isolate' }}>
          {PLATES.map(({ ink, d, origin, rest, delay }, i) => (
            <g
              className={styles.pose}
              key={i}
              style={{ ...pose(rest, {}, { origin, delay }), mixBlendMode: 'multiply' }}
            >
              <g className={styles.pose} style={pose({ x: 10, y: 12 }, { x: 4, y: 5 }, { delay })}>
                <path d={d} fill="#000" opacity="0.5" />
              </g>
              <g filter={grain}>
                <path d={d} fill={shade(ink[1], 0.5)} transform="translate(3 3)" />
                <path d={d} fill={`url(#${id}ink${i})`} />
              </g>
            </g>
          ))}
        </g>

        {PLATES.map(({ glint, origin, rest, delay }, i) => (
          <g className={styles.pose} key={i} style={pose(rest, {}, { origin, delay })}>
            <polyline
              fill="none"
              points={glint}
              stroke="#ffffff"
              strokeLinejoin="round"
              strokeOpacity="0.85"
              strokeWidth="1"
            />
          </g>
        ))}

        <g className={styles.pose} style={pose({ opacity: 0 }, {}, { delay: 480, duration: 260 })}>
          <g clipPath={clip('square')}>
            <g clipPath={clip('arch')} filter={grain}>
              <path d={circle(DISC.center, DISC.r)} fill={GOLD} />
            </g>
          </g>
        </g>
        {[520, 700].map((delay) => (
          <circle
            className={styles.pulse}
            cx={FOCUS[0]}
            cy={FOCUS[1]}
            fill="none"
            key={delay}
            r="24"
            stroke={CREAM}
            strokeWidth="1.25"
            style={pose({}, {}, { origin: FOCUS, delay })}
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
    </div>
  )
}
