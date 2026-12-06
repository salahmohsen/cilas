'use client'

import { useId } from 'react'

import styles from './offerings-art.module.css'
import { FaceGradient, points, pose, RisoGrainFilter, type Point } from './primitives'

const CREAM = '#faf7ee'
/** The rag paper's ink: its lit face, its shaded face, and its dark edge. */
const PAPER_LIT = '#fffdf8'
const PAPER_SHADE = '#e6dec8'
const PAPER_DEEP = '#c7be9f'
const PAPER_EDGE = '#a39b83'
const CAST = '#2b2e16'

/** Cutting-mat crop marks framing the specimen sheet. */
const CROPS = [
  points([
    [58, 52],
    [58, 38],
    [72, 38],
  ]),
  points([
    [328, 38],
    [342, 38],
    [342, 52],
  ]),
  points([
    [58, 278],
    [58, 292],
    [72, 292],
  ]),
  points([
    [328, 292],
    [342, 292],
    [342, 278],
  ]),
]

/** The stem: a gentle S from the cut end at the lower left to the tip at the upper right. */
const STEM: readonly [Point, Point, Point, Point] = [
  [112, 272],
  [166, 236],
  [196, 160],
  [282, 74],
]

const bezier = (t: number, i: 0 | 1): number => {
  const [a, b, c, d] = STEM.map((p) => p[i])
  const u = 1 - t
  return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d
}
const tangent = (t: number, i: 0 | 1): number => {
  const [a, b, c, d] = STEM.map((p) => p[i])
  const u = 1 - t
  return 3 * u * u * (b - a) + 6 * u * t * (c - b) + 3 * t * t * (d - c)
}
const stemAt = (t: number): Point => [bezier(t, 0), bezier(t, 1)]
const stemAngle = (t: number) => (Math.atan2(tangent(t, 1), tangent(t, 0)) * 180) / Math.PI

const STEM_PATH = `M${STEM[0].join(' ')}C${STEM.slice(1)
  .map((p) => p.join(' '))
  .join(' ')}`

/**
 * One leaf: where it grows on the stem, how far it turns off the stem (minus
 * to the upper left, plus to the lower right, zero for the crown), its size,
 * how far it opens on hover, and its delay. Three pairs climb the stem and a
 * crown leaf ends it, each smaller toward the tip, the way 🌿 draws it.
 */
const LEAVES = [
  { t: 0.24, turn: -44, length: 80, width: 25, open: 0 },
  { t: 0.3, turn: 46, length: 76, width: 24, open: 0 },
  { t: 0.48, turn: -42, length: 68, width: 21, open: -2.5 },
  { t: 0.54, turn: 44, length: 64, width: 20, open: 2.5 },
  { t: 0.7, turn: -40, length: 54, width: 17, open: -3 },
  { t: 0.76, turn: 40, length: 50, width: 16, open: 3 },
  { t: 0.97, turn: -4, length: 44, width: 15, open: -2 },
].map((leaf, i) => {
  const base = stemAt(leaf.t)
  const angle = stemAngle(leaf.t) + leaf.turn
  const a = (angle * Math.PI) / 180
  // The light comes from the top left: the half whose outward side faces it is lit.
  const upperLit = Math.sin(a) - Math.cos(a) < 0
  const { length: l, width: w } = leaf
  const rim = (side: 1 | -1) =>
    `M0 0C${l * 0.18} ${side * w * 0.92} ${l * 0.6} ${side * w * 0.92} ${l} 0`
  const half = (side: 1 | -1) => `${rim(side)}Z`
  return {
    ...leaf,
    base,
    transform: `translate(${base.map((n) => Math.round(n * 100) / 100).join(' ')}) rotate(${Math.round(angle * 100) / 100})`,
    lit: half(upperLit ? -1 : 1),
    shaded: half(upperLit ? 1 : -1),
    outline: `${half(-1)}${half(1)}`,
    edgeGlint: rim(upperLit ? -1 : 1),
    midrib: `M${l * 0.06} 0Q${l * 0.5} ${upperLit ? -1.5 : 1.5} ${l * 0.9} 0`,
    delay: 40 + i * 30,
  }
})

/** The whole sprig breathes about its cut end. */
const SPRIG_POSE = pose(
  {},
  { y: -2, rotate: -1.5, scale: 1.035 },
  { origin: STEM[0], duration: 600 },
)
/** The cast shadow drops further as the sprig lifts. */
const SHADOW_POSE = pose({ x: 8, y: 10 }, { x: 12, y: 15 }, { duration: 600 })

/**
 * Short Courses & Workshops: a 🌿 herb sprig on olive, cut in the same warm
 * rag-paper white as a printmaker's proof. A slender S-curved stem climbs from
 * the lower left to the upper right, carrying three pairs of pointed leaves and
 * a crown leaf, each split down its midrib into a lit half and a shaded half.
 * On hover the sprig lifts and breathes, and its upper leaves open a little.
 */
export function WorkshopsArt() {
  const id = useId()
  const grain = `url(#${id}grain)`

  const leafPose = ({ open, base, delay }: (typeof LEAVES)[number]) =>
    pose({}, { rotate: open }, { origin: base, delay, duration: 600 })

  return (
    <div className={`${styles.field} ${styles.olive}`}>
      <svg
        className={styles.heightSized}
        style={{ aspectRatio: '400 / 330' }}
        viewBox="0 0 400 330"
      >
        <defs>
          <RisoGrainFilter id={`${id}grain`} />
          <FaceGradient direction="down" from="#8b9256" id={`${id}table`} to="#757c46" />
          <FaceGradient direction="diagonal" from={PAPER_LIT} id={`${id}lit`} to={CREAM} />
          <FaceGradient direction="diagonal" from={PAPER_SHADE} id={`${id}shade`} to={PAPER_DEEP} />
        </defs>

        {/* Subtle full-bleed olive worktable gradient */}
        <rect fill={`url(#${id}table)`} height="1000" width="2400" x="-1000" y="-300" />

        {/* Swiss cutting-mat crop marks & horizontal registration baseline */}
        <g fill="none" stroke={CREAM} vectorEffect="non-scaling-stroke">
          <g strokeOpacity="0.48" strokeWidth="1.15">
            {CROPS.map((crop) => (
              <polyline key={crop} points={crop} />
            ))}
          </g>
          <line strokeOpacity="0.18" x1="-1000" x2="1400" y1="292" y2="292" />
          <g strokeOpacity="0.3">
            {Array.from({ length: 13 }, (_, i) => (
              <line key={i} x1={80 + i * 20} x2={80 + i * 20} y1="296" y2={i % 2 ? '300' : '304'} />
            ))}
          </g>
        </g>

        <g className={styles.pose} style={SPRIG_POSE}>
          {/* Soft olive cast shadow, one layer so overlaps never darken twice */}
          <g className={styles.pose} style={SHADOW_POSE}>
            <g fill={CAST} opacity="0.36">
              <path d={STEM_PATH} fill="none" stroke={CAST} strokeLinecap="round" strokeWidth="5" />
              {LEAVES.map((leaf) => (
                <g className={styles.pose} key={leaf.t} style={leafPose(leaf)}>
                  <path d={leaf.outline} transform={leaf.transform} />
                </g>
              ))}
            </g>
          </g>

          {/* Stem: dark edge, then the cream face, speckled together */}
          <g filter={grain}>
            <path
              d={STEM_PATH}
              fill="none"
              stroke={PAPER_EDGE}
              strokeLinecap="round"
              strokeWidth="5"
              transform="translate(2 2.5)"
            />
            <path d={STEM_PATH} fill="none" stroke={CREAM} strokeLinecap="round" strokeWidth="5" />
          </g>

          {/* Stem glint along its lit side, under the leaves */}
          <path
            d={STEM_PATH}
            fill="none"
            stroke="#ffffff"
            strokeLinecap="round"
            strokeOpacity="0.7"
            strokeWidth="1"
            transform="translate(-1.2 -1)"
          />

          {LEAVES.map((leaf) => (
            <g className={styles.pose} key={leaf.t} style={leafPose(leaf)}>
              <g filter={grain}>
                {/* The dark edge drops down-right on screen, whatever the leaf's turn */}
                <path
                  d={leaf.outline}
                  fill={PAPER_EDGE}
                  transform={`translate(1.5 2) ${leaf.transform}`}
                />
                <g transform={leaf.transform}>
                  <path d={leaf.shaded} fill={`url(#${id}shade)`} />
                  <path d={leaf.lit} fill={`url(#${id}lit)`} />
                </g>
              </g>
              {/* Clean glints outside the speckle: the midrib and the lit edge */}
              <g fill="none" stroke="#ffffff" strokeLinecap="round" transform={leaf.transform}>
                <path d={leaf.midrib} strokeOpacity="0.6" strokeWidth="1" />
                {/* Only the middle of the rim, so the glint fades in from the base and tip */}
                <path
                  d={leaf.edgeGlint}
                  pathLength="100"
                  strokeDasharray="0 14 70 100"
                  strokeOpacity="0.85"
                  strokeWidth="1.1"
                />
              </g>
            </g>
          ))}
        </g>
      </svg>
    </div>
  )
}
