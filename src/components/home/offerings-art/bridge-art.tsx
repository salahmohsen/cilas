'use client'

import { useId } from 'react'

import {
  add,
  FaceGradient,
  isoBoxFaces,
  points,
  polar,
  pose,
  RisoGrainFilter,
  type Point,
} from './primitives'
import styles from './offerings-art.module.css'

const HORIZON = 186
/** The arch's centre sits on the horizon, so the arch and its reflection make one circle. */
const CENTER: Point = [200, HORIZON]
const OUTER = 100
const INNER = 80
/** Depth: back into the picture, up and to the right. */
const BACK: Point = [10, -7]
const DECK = HORIZON - OUTER
/** The sun's path: a wider circle round the same centre, from over one pier to over the other. */
const ORBIT = 160
const SUN_TURN = 42
const LIFT = 6
const SWEEP = 160

/** The point at `angle` degrees on a circle round the centre, counted up from the right. */
const at = (radius: number, angle: number, offset: Point = [0, 0]): Point =>
  add(polar(CENTER, radius, -angle), offset)

/** The upper half of a circle round the centre, left to right. */
const halfCircle = (radius: number, offset: Point = [0, 0]) =>
  Array.from({ length: 37 }, (_, i) => at(radius, 180 - i * 5, offset))

const ARCH = [...halfCircle(OUTER), ...halfCircle(INNER).reverse()]
/** The curved band the arch's thickness shows: lit across its back, dark under its soffit. */
const EXTRADOS = [...halfCircle(OUTER), ...halfCircle(OUTER, BACK).reverse()]
const SOFFIT = [...halfCircle(INNER), ...halfCircle(INNER, BACK).reverse()]
const KEYSTONE = [at(OUTER, 96), at(OUTER, 84), at(INNER, 84), at(INNER, 96)]

/**
 * The two piers, Semester 1 and Semester 2, as steps that climb to the deck.
 * Drawn left to right, so each step hides the dark side of the one before.
 */
const STEPS = [
  { x: 52, width: 16, top: 150 },
  { x: 68, width: 16, top: 118 },
  { x: 84, width: 20, top: DECK },
  { x: 296, width: 20, top: DECK },
  { x: 316, width: 16, top: 118 },
  { x: 332, width: 16, top: 150 },
].map(({ x, width, top }) => isoBoxFaces([x, top], [width, 0], BACK, HORIZON - top))

const DECK_SLAB = isoBoxFaces([80, DECK - 6], [240, 0], BACK, 6)

/** Elevation marks up the left margin, and the centre line. */
const ELEVATION = Array.from({ length: 8 }, (_, i) => HORIZON - i * 16)

/** Turns the scene upside down about the horizon. */
const MIRROR = `matrix(1 0 0 -1 0 ${2 * HORIZON})`

function Scene({ id }: { id: string }) {
  const fill = (name: string) => `url(#${id}${name})`
  return (
    <>
      <g
        className={styles.pose}
        style={pose(
          { rotate: -SUN_TURN },
          { rotate: SUN_TURN },
          { origin: CENTER, duration: 1400 },
        )}
      >
        <g filter={fill('grain')}>
          <circle cx={CENTER[0]} cy={CENTER[1] - ORBIT} fill={fill('sun')} r="19" />
        </g>
      </g>
      <g className={styles.pose} style={pose({}, { y: -LIFT }, { duration: 900 })}>
        <g filter={fill('grain')}>
          <polygon fill={fill('side')} points={points(SOFFIT)} />
          <polygon fill={fill('top')} points={points(EXTRADOS)} />
          <polygon fill={fill('front')} points={points(ARCH)} />
          <polygon fill={fill('top')} points={points(KEYSTONE)} />
          {[...STEPS, DECK_SLAB].map((faces, i) => (
            <g key={i}>
              <polygon fill={fill('side')} points={points(faces.side)} />
              <polygon fill={fill('top')} points={points(faces.top)} />
              <polygon fill={fill('front')} points={points(faces.front)} />
            </g>
          ))}
        </g>
        <g fill="none" stroke="#eaf2ff" strokeLinejoin="round" strokeWidth="1.25">
          <polyline points={points(halfCircle(OUTER).slice(0, 19))} />
          {[...STEPS, DECK_SLAB].map((faces, i) => (
            <polyline key={i} points={points(faces.glint)} />
          ))}
        </g>
      </g>
    </>
  )
}

/**
 * The Bridge Programme: an arch between two stepped piers over a still
 * river, the arch and its reflection one full circle. On hover the sun
 * crosses from the first pier to the second, the bridge rises a little (so
 * its reflection sinks), and a band of light runs across the water.
 */
export function BridgeArt() {
  const id = useId()
  return (
    <div className={`${styles.field} ${styles.cobalt}`}>
      <svg
        className={styles.heightSized}
        style={{ aspectRatio: '400 / 308' }}
        viewBox="0 0 400 308"
      >
        <defs>
          <RisoGrainFilter id={`${id}grain`} />
          <FaceGradient direction="down" from="#0034a8" id={`${id}sky`} to="#4a93ff" />
          <FaceGradient direction="down" from="#001a57" id={`${id}water`} to="#00081f" />
          <FaceGradient direction="diagonal" from="#ffffff" id={`${id}sun`} to="#b9d6ff" />
          <FaceGradient direction="down" from="#f2f7ff" id={`${id}top`} to="#a9cbff" />
          <FaceGradient direction="diagonal" from="#6aa6ff" id={`${id}front`} to="#0a3fb0" />
          <FaceGradient direction="down" from="#05286e" id={`${id}side`} to="#021238" />
          <clipPath id={`${id}below`}>
            <rect height="1000" width="2400" x="-1000" y={HORIZON} />
          </clipPath>
          <clipPath id={`${id}pool`}>
            <circle cx={CENTER[0]} cy={CENTER[1]} r={OUTER} />
          </clipPath>
        </defs>
        <rect fill="#0034a8" height="1000" width="2400" x="-1000" y="-1000" />
        <rect fill={`url(#${id}sky)`} height={HORIZON} width="2400" x="-1000" y="0" />
        <rect fill={`url(#${id}water)`} height="1000" width="2400" x="-1000" y={HORIZON} />
        <g fill="none" stroke="#eaf2ff" vectorEffect="non-scaling-stroke">
          <circle
            cx={CENTER[0]}
            cy={CENTER[1]}
            r={ORBIT}
            strokeDasharray="2 5"
            strokeOpacity="0.35"
          />
          <line strokeDasharray="2 5" strokeOpacity="0.25" x1="200" x2="200" y1="14" y2="294" />
          {ELEVATION.map((y, i) => (
            <line key={y} strokeOpacity="0.45" x1="40" x2={i % 2 ? 44 : 48} y1={y} y2={y} />
          ))}
        </g>
        <Scene id={id} />
        <g clipPath={`url(#${id}below)`}>
          <g opacity="0.5" transform={MIRROR}>
            <Scene id={id} />
          </g>
          <rect fill="#001a57" height="1000" opacity="0.4" width="2400" x="-1000" y={HORIZON} />
          <g clipPath={`url(#${id}pool)`}>
            <g
              className={styles.pose}
              style={pose({ x: -SWEEP }, { x: SWEEP }, { duration: 1400, delay: 150 })}
            >
              <polygon
                fill="#eaf2ff"
                opacity="0.3"
                points={points([
                  [190, HORIZON],
                  [214, HORIZON],
                  [194, HORIZON + OUTER],
                  [170, HORIZON + OUTER],
                ])}
              />
            </g>
          </g>
        </g>
        <line
          stroke="#eaf2ff"
          strokeOpacity="0.7"
          vectorEffect="non-scaling-stroke"
          x1="-1000"
          x2="1400"
          y1={HORIZON}
          y2={HORIZON}
        />
      </svg>
    </div>
  )
}
