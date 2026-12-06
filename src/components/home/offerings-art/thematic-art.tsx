'use client'

import { motion, useReducedMotion, type Transition } from 'motion/react'
import { useId, useRef, type SVGProps } from 'react'

import { add, polar, pose, RisoGrainFilter, useCardHover, type Point } from './primitives'
import styles from './offerings-art.module.css'

const CENTER: Point = [200, 214]
const RADIUS = 78
/** How far each lens sits from the centre: poised apart, then converged. */
const APART = 72
const TOGETHER = 42
const SHADOW: Point = [9, 11]
const HIGHLIGHT: Point = [-12, -14]
const CREAM = '#fff5e6'

/**
 * The three fields of study as lenses: philosophical and poetic inquiry at the
 * top, historical consciousness at the lower left, ethnographic study at the
 * lower right. Each turns a little on its own way in.
 */
const LENSES = [
  { angle: -90, turn: 32, deep: '#e9ac2c', light: '#ffd166' },
  { angle: 150, turn: -32, deep: '#3d0701', light: '#5e0d02' },
  { angle: 30, turn: 32, deep: '#e2702e', light: '#ff9e5e' },
].map((lens) => {
  return {
    ...lens,
    apart: polar(CENTER, APART, lens.angle),
    together: polar(CENTER, TOGETHER, lens.angle),
  }
})

/** Where two lenses overprint, and the ink each pair makes. */
const OVERPRINTS = [
  { under: 0, over: 1, ink: '#b4400b' },
  { under: 0, over: 2, ink: '#ff7f2a' },
  { under: 1, over: 2, ink: '#8f1d04' },
] as const

/** Degree marks round the centre, a longer one every 30°. */
const TICKS = Array.from({ length: 72 }, (_, i) => ({
  from: polar(CENTER, 176, i * 5),
  to: polar(CENTER, i % 6 ? 180 : 186, i * 5),
}))

/** A quarter of the rim, from about eight o'clock round to eleven: where the light catches. */
const RIM = 2 * Math.PI * RADIUS
const RIM_DASH = `${RIM * 0.22} ${RIM * 0.78}`
const RIM_OFFSET = -RIM * (190 / 360)

/**
 * Thematic courses: three lenses on vermilion, one per field of study, where
 * they overlap the inks overprint, and where all three meet the paper shows.
 * On hover they glide in and turn into one focus: the meeting grows, and a
 * focus ring settles round it.
 */
export function ThematicArt() {
  const ref = useRef<SVGSVGElement>(null)
  const hovered = useCardHover(ref)
  const reduced = useReducedMotion()
  const id = useId()
  const transition: Transition = { duration: reduced ? 0 : 0.9, ease: [0.22, 1, 0.36, 1] }
  const centers = LENSES.map((lens) => (hovered ? lens.together : lens.apart))

  /** A circle on lens `i`, moved by `offset`; every copy of a lens glides together. */
  const disc = (
    i: number,
    {
      offset = [0, 0],
      ...paint
    }: Pick<
      SVGProps<SVGCircleElement>,
      'fill' | 'strokeDasharray' | 'strokeDashoffset' | 'strokeLinecap'
    > & { offset?: Point } = {},
  ) => {
    const [cx, cy] = add(centers[i], offset)
    return (
      <motion.circle
        animate={{ cx, cy }}
        initial={false}
        r={RADIUS}
        transition={transition}
        {...paint}
      />
    )
  }
  const clip = (i: number) => `url(#${id}lens${i})`

  return (
    <div className={`${styles.field} ${styles.vermilion}`}>
      <svg className={`${styles.heightSized} aspect-square`} ref={ref} viewBox="0 0 400 400">
        <defs>
          <RisoGrainFilter id={`${id}grain`} />
          {LENSES.map((_, i) => (
            <clipPath id={`${id}lens${i}`} key={i}>
              {disc(i)}
            </clipPath>
          ))}
        </defs>
        <g stroke={CREAM} vectorEffect="non-scaling-stroke">
          <g strokeOpacity="0.3">
            <line x1="-1000" x2="1400" y1={CENTER[1]} y2={CENTER[1]} />
            <line x1={CENTER[0]} x2={CENTER[0]} y1="-1000" y2="1400" />
          </g>
          <g strokeOpacity="0.4">
            {TICKS.map(({ from, to }, i) => (
              <line key={i} x1={from[0]} x2={to[0]} y1={from[1]} y2={to[1]} />
            ))}
          </g>
        </g>
        <g fill="#7a1402" filter={`url(#${id}grain)`} opacity="0.55">
          {LENSES.map((_, i) => (
            <g key={i}>{disc(i, { offset: SHADOW })}</g>
          ))}
        </g>
        <g filter={`url(#${id}grain)`}>
          {LENSES.map(({ deep, light }, i) => (
            <g clipPath={clip(i)} key={i}>
              {disc(i, { fill: deep })}
              {disc(i, { fill: light, offset: HIGHLIGHT })}
            </g>
          ))}
          {OVERPRINTS.map(({ under, over, ink }) => (
            <g clipPath={clip(under)} key={ink}>
              {disc(over, { fill: ink })}
            </g>
          ))}
          <g clipPath={clip(0)}>
            <g clipPath={clip(1)}>{disc(2, { fill: CREAM })}</g>
          </g>
        </g>
        <g fill="none" stroke={CREAM} strokeWidth="1.5">
          {LENSES.map((_, i) => (
            <g key={i}>
              {disc(i, {
                strokeDasharray: RIM_DASH,
                strokeDashoffset: RIM_OFFSET,
                strokeLinecap: 'round',
              })}
            </g>
          ))}
        </g>
        {LENSES.map(({ angle, turn }, i) => (
          <motion.g
            animate={{ x: centers[i][0], y: centers[i][1], rotate: angle + (hovered ? turn : 0) }}
            initial={false}
            key={i}
            transition={transition}
          >
            <circle fill="none" r={RADIUS} />
            <circle
              fill="none"
              r={RADIUS - 18}
              stroke={CREAM}
              strokeOpacity="0.45"
              vectorEffect="non-scaling-stroke"
            />
            <rect fill={CREAM} height="12" width="4" x={RADIUS - 16} y="-2" />
          </motion.g>
        ))}
        <g
          className={styles.pose}
          style={pose({ scale: 1.4, opacity: 0 }, {}, { origin: CENTER, delay: 250 })}
        >
          <g fill="none" stroke={CREAM} strokeWidth="1.5">
            <circle cx={CENTER[0]} cy={CENTER[1]} r="26" />
            {[0, 90, 180, 270].map((turn) => (
              <line
                key={turn}
                transform={`rotate(${turn} ${CENTER[0]} ${CENTER[1]})`}
                x1={CENTER[0]}
                x2={CENTER[0]}
                y1={CENTER[1] - 32}
                y2={CENTER[1] - 22}
              />
            ))}
          </g>
        </g>
      </svg>
    </div>
  )
}
