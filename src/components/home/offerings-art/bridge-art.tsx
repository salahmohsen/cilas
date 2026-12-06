'use client'

import { useId } from 'react'

import styles from './offerings-art.module.css'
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

const HORIZON = 192
/** The arch centre sits on the Nile horizon so arch and reflection form a full 1-year circle. */
const CENTER: Point = [200, HORIZON]
const OUTER = 66
const INNER = 48
/** Isometric depth receding up-right into the picture plane. */
const BACK: Point = [9, -6]
const DECK = HORIZON - OUTER
/** Solar orbit radius crowning the span clearly above both semesters. */
const ORBIT = 140
const SUN_TURN = 30
const LIFT = 5
const SWEEP = 120

const at = (radius: number, angle: number, offset: Point = [0, 0]): Point =>
  add(polar(CENTER, radius, -angle), offset)

const halfCircle = (radius: number, offset: Point = [0, 0]) =>
  Array.from({ length: 37 }, (_, i) => at(radius, 180 - i * 5, offset))

const ARCH = [...halfCircle(OUTER), ...halfCircle(INNER).reverse()]
const EXTRADOS = [...halfCircle(OUTER), ...halfCircle(OUTER, BACK).reverse()]
const SOFFIT = [...halfCircle(INNER), ...halfCircle(INNER, BACK).reverse()]

/** Sculpted keystone locking Semester 1 and Semester 2 at the crown. */
const KEYSTONE_FRONT = [at(OUTER + 3, 98), at(OUTER + 3, 82), at(INNER - 1, 82), at(INNER - 1, 98)]
const KEYSTONE_TOP = [
  at(OUTER + 3, 98),
  at(OUTER + 3, 82),
  at(OUTER + 3, 82, BACK),
  at(OUTER + 3, 98, BACK),
]

/** Semester 1 (left abutment): solid pier housing three rhythmic core-course colonnade bays. */
const LEFT_FOOT = isoBoxFaces([60, 160], [12, 0], BACK, HORIZON - 160)
const LEFT_PIER = isoBoxFaces([72, DECK], [62, 0], BACK, HORIZON - DECK)

/** Three recessed arched bays carved into the left pier for the three core courses. */
const CORE_BAYS = [85, 103, 121].map((cx) => {
  const halfW = 5.5
  const springY = 152
  const baseY = 186
  return {
    cx,
    archPath: `M${cx - halfW} ${baseY}V${springY}A${halfW} ${halfW} 0 0 1 ${cx + halfW} ${springY}V${baseY}Z`,
    shadowPath: `M${cx - halfW + 1.8} ${baseY}V${springY + 1}A${halfW - 1} ${halfW - 1} 0 0 1 ${cx + halfW} ${springY + 1}V${baseY}Z`,
    glint: `M${cx - halfW} ${baseY}V${springY}A${halfW} ${halfW} 0 0 1 ${cx} ${springY - halfW}`,
  }
})

/** Semester 2 (right abutment): open studio pavilion with descending riverside terrace steps. */
const RIGHT_PIER = isoBoxFaces([266, DECK], [40, 0], BACK, HORIZON - DECK)
const RIGHT_STEP_MID = isoBoxFaces([306, 148], [14, 0], BACK, HORIZON - 148)
const RIGHT_STEP_LOW = isoBoxFaces([320, 170], [14, 0], BACK, HORIZON - 170)

/** Continuous sunlit bridge deck slab spanning both semesters. */
const DECK_SLAB = isoBoxFaces([70, DECK - 7], [238, 0], BACK, 7)

/** Rooftop studio pergola crowning Semester 2's open terrace (a Day at CILAS). */
const PERGOLA_ROOF = isoBoxFaces([266, DECK - 22], [42, 0], BACK, 5.5)
const PERGOLA_POST_L = isoBoxFaces([270, DECK - 16.5], [4, 0], [4, -3], 9.5)
const PERGOLA_POST_R = isoBoxFaces([300, DECK - 16.5], [4, 0], [4, -3], 9.5)

/** Architectural elevation scale ticks along the left margin. */
const ELEVATION = Array.from({ length: 8 }, (_, i) => HORIZON - i * 16)

/** Mirror transform across the Nile horizon. */
const MIRROR = `matrix(1 0 0 -1 0 ${2 * HORIZON})`

const ORBIT_ARC = `M${CENTER[0] - ORBIT} ${CENTER[1]}A${ORBIT} ${ORBIT} 0 0 1 ${CENTER[0] + ORBIT} ${CENTER[1]}`

function BridgeScene({ id }: { id: string }) {
  const fill = (name: string) => `url(#${id}${name})`
  return (
    <>
      {/* Orbiting Cairo sun: arcs smoothly from Semester 1 toward Semester 2 */}
      <g
        className={styles.pose}
        style={pose(
          { rotate: -SUN_TURN },
          { rotate: SUN_TURN },
          { origin: CENTER, duration: 1250 },
        )}
      >
        <circle
          cx={CENTER[0]}
          cy={CENTER[1] - ORBIT}
          fill="none"
          r="25"
          stroke="#fff6d6"
          strokeOpacity="0.32"
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
        />
        <g filter={fill('grain')}>
          <circle cx={CENTER[0]} cy={CENTER[1] - ORBIT} fill={fill('sun')} r="18" />
        </g>
        <path
          d={`M${CENTER[0] - 13} ${CENTER[1] - ORBIT - 12}A18 18 0 0 1 ${CENTER[0] + 5} ${CENTER[1] - ORBIT - 17}`}
          fill="none"
          stroke="#ffffff"
          strokeLinecap="round"
          strokeOpacity="0.9"
          strokeWidth="1.25"
        />
      </g>

      {/* Main architectural bridge span and two semester piers */}
      <g className={styles.pose} style={pose({}, { y: -LIFT }, { duration: 850 })}>
        <g filter={fill('grain')}>
          {/* Arch thickness soffit, top extrados, and sculpted front */}
          <polygon fill={fill('side')} points={points(SOFFIT)} />
          <polygon fill={fill('top')} points={points(EXTRADOS)} />
          <polygon fill={fill('front')} points={points(ARCH)} />

          {/* Left abutment (Semester 1) + right stepped terrace (Semester 2) + deck */}
          {[LEFT_FOOT, LEFT_PIER, RIGHT_PIER, RIGHT_STEP_MID, RIGHT_STEP_LOW, DECK_SLAB].map(
            (faces, i) => (
              <g key={i}>
                <polygon fill={fill('side')} points={points(faces.side)} />
                <polygon fill={fill('top')} points={points(faces.top)} />
                <polygon fill={fill('front')} points={points(faces.front)} />
              </g>
            ),
          )}

          {/* Three Semester-1 core-course colonnade portals carved into the left pier */}
          {CORE_BAYS.map((bay) => (
            <g key={bay.cx}>
              <path d={bay.archPath} fill={fill('recess')} />
              <path d={bay.shadowPath} fill="#02113a" opacity="0.65" />
              <rect
                fill="#ffd875"
                height="2.5"
                opacity="0.88"
                width="11"
                x={bay.cx - 5.5}
                y="183.5"
              />
            </g>
          ))}

          {/* Open studio gallery opening in Semester 2's right pier */}
          <rect fill={fill('recess')} height="44" width="20" x="276" y="142" />
          <rect fill={fill('studioGlow')} height="38" opacity="0.92" width="14" x="280" y="148" />
          <rect fill="#041954" height="38" opacity="0.28" width="3.5" x="280" y="148" />

          {/* Modernist terracotta rooftop pergola crowning Semester 2 */}
          {[PERGOLA_POST_L, PERGOLA_POST_R].map((faces, i) => (
            <g key={i}>
              <polygon fill={fill('side')} points={points(faces.side)} />
              <polygon fill={fill('top')} points={points(faces.top)} />
            </g>
          ))}
          <polygon fill={fill('terraSide')} points={points(PERGOLA_ROOF.side)} />
          <polygon fill={fill('terraTop')} points={points(PERGOLA_ROOF.top)} />
          <polygon fill={fill('terraFront')} points={points(PERGOLA_ROOF.front)} />
        </g>

        {/* Central ochre-gold keystone locking the two semesters */}
        <g className={styles.pose} style={pose({}, { y: -2.5 }, { delay: 70, duration: 800 })}>
          <g filter={fill('grain')}>
            <polygon fill={fill('sun')} points={points(KEYSTONE_TOP)} />
            <polygon fill={fill('keystone')} points={points(KEYSTONE_FRONT)} />
          </g>
          <polyline
            fill="none"
            points={points([KEYSTONE_TOP[0], KEYSTONE_TOP[1], KEYSTONE_TOP[2]])}
            stroke="#ffffff"
            strokeLinejoin="round"
            strokeOpacity="0.95"
            strokeWidth="1.25"
          />
        </g>

        {/* Razor-sharp white top-left glints outside the grain filter */}
        <g
          fill="none"
          stroke="#ffffff"
          strokeLinejoin="round"
          strokeOpacity="0.88"
          strokeWidth="1.15"
        >
          <polyline points={points(halfCircle(OUTER).slice(0, 19))} />
          {[LEFT_FOOT, LEFT_PIER, RIGHT_PIER, RIGHT_STEP_MID, RIGHT_STEP_LOW, DECK_SLAB].map(
            (faces, i) => (
              <polyline key={i} points={points(faces.glint)} />
            ),
          )}
          <polyline points={points(PERGOLA_ROOF.glint)} />
          {CORE_BAYS.map((bay) => (
            <path d={bay.glint} key={bay.cx} strokeOpacity="0.55" strokeWidth="1" />
          ))}
        </g>
      </g>
    </>
  )
}

/**
 * Bridge Programme (Neon variant): a modernist two-pier Cairo bridge spanning
 * the Nile horizon. The left pier holds three rhythmic arched colonnade bays
 * for Semester 1's three core courses; the right pier opens into a stepped
 * studio terrace crowned by a terracotta pergola for Semester 2 and "A Day at
 * CILAS". Arch and reflection complete the full one-year circle as the Cairo
 * sun arcs across the keystone on hover.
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
          <FaceGradient direction="down" from="#0044d6" id={`${id}sky`} to="#287aff" />
          <FaceGradient direction="down" from="#002375" id={`${id}water`} to="#000d33" />
          <FaceGradient direction="diagonal" from="#fff8db" id={`${id}sun`} to="#f2ae2e" />
          <FaceGradient direction="diagonal" from="#ffe18c" id={`${id}keystone`} to="#d68511" />
          <FaceGradient direction="down" from="#faf6eb" id={`${id}top`} to="#c4dcff" />
          <FaceGradient direction="diagonal" from="#69a5ff" id={`${id}front`} to="#0d42c4" />
          <FaceGradient direction="down" from="#062875" id={`${id}side`} to="#02113a" />
          <FaceGradient direction="down" from="#041d5c" id={`${id}recess`} to="#020d2e" />
          <FaceGradient direction="diagonal" from="#ffcf66" id={`${id}studioGlow`} to="#eb6528" />
          <FaceGradient direction="down" from="#ff8c66" id={`${id}terraTop`} to="#f25929" />
          <FaceGradient direction="diagonal" from="#f25728" id={`${id}terraFront`} to="#bd2906" />
          <FaceGradient direction="down" from="#871c03" id={`${id}terraSide`} to="#4f0f02" />
          <clipPath id={`${id}below`}>
            <rect height="1000" width="2400" x="-1000" y={HORIZON} />
          </clipPath>
          <clipPath id={`${id}pool`}>
            <circle cx={CENTER[0]} cy={CENTER[1]} r={OUTER + 4} />
          </clipPath>
        </defs>

        {/* Full-bleed sky & Nile water bands extending past wide viewports */}
        <rect fill="#0044d6" height="1000" width="2400" x="-1000" y="-1000" />
        <rect fill={`url(#${id}sky)`} height={HORIZON} width="2400" x="-1000" y="0" />
        <rect fill={`url(#${id}water)`} height="1000" width="2400" x="-1000" y={HORIZON} />

        {/* Swiss architectural drafting lines: orbital arc, centre axis & elevation scale */}
        <g fill="none" stroke="#eef4ff" vectorEffect="non-scaling-stroke">
          <path d={ORBIT_ARC} strokeDasharray="3 5" strokeOpacity="0.35" />
          <line strokeDasharray="2 5" strokeOpacity="0.22" x1="200" x2="200" y1="16" y2="294" />
          {ELEVATION.map((y, i) => (
            <line key={y} strokeOpacity="0.45" x1="48" x2={i % 2 ? 52 : 57} y1={y} y2={y} />
          ))}
        </g>

        <BridgeScene id={id} />

        {/* Mirrored 1-year reflection cycle in the Nile water */}
        <g clipPath={`url(#${id}below)`}>
          <g opacity="0.48" transform={MIRROR}>
            <BridgeScene id={id} />
          </g>
          <rect fill="#001c63" height="1000" opacity="0.34" width="2400" x="-1000" y={HORIZON} />

          {/* Subtle horizontal Nile ripple marks */}
          <g stroke="#cfe2ff" strokeOpacity="0.22" vectorEffect="non-scaling-stroke">
            <line x1="110" x2="290" y1={HORIZON + 20} y2={HORIZON + 20} />
            <line x1="132" x2="268" y1={HORIZON + 42} y2={HORIZON + 42} />
            <line x1="154" x2="246" y1={HORIZON + 64} y2={HORIZON + 64} />
          </g>

          {/* Luminous sunlight reflection bands gliding across the arch pool on hover */}
          <g clipPath={`url(#${id}pool)`}>
            <g
              className={styles.pose}
              style={pose({ x: -SWEEP }, { x: SWEEP }, { duration: 1250, delay: 80 })}
            >
              <polygon
                fill="#fff6d6"
                opacity="0.28"
                points={points([
                  [188, HORIZON],
                  [214, HORIZON],
                  [192, HORIZON + OUTER + 4],
                  [166, HORIZON + OUTER + 4],
                ])}
              />
              <polygon
                fill="#ffffff"
                opacity="0.2"
                points={points([
                  [222, HORIZON],
                  [232, HORIZON],
                  [210, HORIZON + OUTER + 4],
                  [200, HORIZON + OUTER + 4],
                ])}
              />
            </g>
          </g>
        </g>

        {/* Crisp Nile horizon rule */}
        <line
          stroke="#f5f8ff"
          strokeOpacity="0.78"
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
