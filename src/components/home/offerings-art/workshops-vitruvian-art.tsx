'use client'

import { useId } from 'react'

import styles from './offerings-art.module.css'
import { FaceGradient, points, polar, pose, RisoGrainFilter, type Point } from './primitives'
import { CREAM, Worktable } from './workshops-table'

const round = (n: number) => Math.round(n * 100) / 100

/**
 * Leonardo's geometry. The square (side S) and the circle stand on one line;
 * the circle's radius is 0.606·S and its centre is the navel, so it rises
 * above the square's top and meets that top line at two points.
 */
const S = 160
const XC = 200
const BASE = 262
const TOP = BASE - S
const R = 0.606 * S
const NAVEL: Point = [XC, round(BASE - R)]
const HEAD = S / 8
const GROIN_Y = BASE - S / 2

/** Where the square stance's fingertips meet the square's side. */
const SQUARE_HAND: Point = [XC + S / 2, 0]
/** Where the circle meets the square's top: the circle stance's fingertips. */
const CIRCLE_HAND: Point = [round(XC + Math.sqrt(R * R - (NAVEL[1] - TOP) ** 2)), TOP]

/**
 * The shoulder sits where one arm length reaches both the square's side
 * (level) and the circle-top point (raised), so the circle stance is the
 * square stance's arm turned about its own joint.
 */
const SHOULDER_X = XC + 16
const ARM_LENGTH = SQUARE_HAND[0] - SHOULDER_X
const SHOULDER: Point = [
  SHOULDER_X,
  round(TOP + Math.sqrt(ARM_LENGTH ** 2 - (CIRCLE_HAND[0] - SHOULDER_X) ** 2)),
]
const HAND: Point = [SQUARE_HAND[0], SHOULDER[1]]
const ARM_RAISE = round(
  (Math.atan2(TOP - SHOULDER[1], CIRCLE_HAND[0] - SHOULDER_X) * 180) / Math.PI,
)

const HIP: Point = [XC + 4.5, GROIN_Y + 2]
const SOLE: Point = [XC + 3, BASE]

const rotateAbout = ([x, y]: Point, [ox, oy]: Point, degrees: number): Point => {
  const a = (degrees * Math.PI) / 180
  const [dx, dy] = [x - ox, y - oy]
  return [ox + dx * Math.cos(a) - dy * Math.sin(a), oy + dx * Math.sin(a) + dy * Math.cos(a)]
}
const fromNavel = (p: Point) => Math.hypot(p[0] - NAVEL[0], p[1] - NAVEL[1])

/** The turn that swings the sole out from the hip until it lands on the circle's lower arc. */
function legSpread() {
  let [lo, hi] = [-10, -70]
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    if (fromNavel(rotateAbout(SOLE, HIP, mid)) > R) lo = mid
    else hi = mid
  }
  return round(lo)
}
const LEG_SPREAD = legSpread()
const [spreadX, spreadY] = rotateAbout(SOLE, HIP, LEG_SPREAD)
const SPREAD_SOLE: Point = [round(spreadX), round(spreadY)]

/** One side of a limb: distance along it (0 to 1), then the width on each side of its axis. */
type Section = readonly [t: number, plus: number, minus: number]

/**
 * A limb's outline from joint to tip: `plus` widths lie to the axis's right
 * as it runs (below an arm pointing right, inside a right leg), `minus` to its
 * left. The tip lands exactly on `to`.
 */
function limb(from: Point, to: Point, sections: readonly Section[]): Point[] {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1])
  const u: Point = [(to[0] - from[0]) / length, (to[1] - from[1]) / length]
  const n: Point = [-u[1], u[0]]
  const at = (t: number, side: number): Point => [
    from[0] + u[0] * t * length + n[0] * side,
    from[1] + u[1] * t * length + n[1] * side,
  ]
  const cap = sections[0][1]
  return [
    [from[0] - u[0] * cap, from[1] - u[1] * cap],
    ...sections.map(([t, plus]) => at(t, plus)),
    to,
    ...sections.map(([t, , minus]) => at(t, -minus)).reverse(),
  ]
}

/** Shoulder, upper arm, elbow, forearm, wrist, palm, fingers. Below, then above. */
const ARM: readonly Section[] = [
  [0, 6, 6.4],
  [0.14, 5.4, 5.6],
  [0.32, 4.3, 4.4],
  [0.46, 3.3, 3.4],
  [0.57, 3.7, 3.8],
  [0.8, 2.3, 2.4],
  [0.87, 2.8, 2.7],
  [0.95, 2, 1.8],
]

/** Hip, thigh, knee, calf, ankle. Inside, then outside. */
const LEG: readonly Section[] = [
  [0, 4.5, 11],
  [0.1, 4.2, 10.4],
  [0.3, 3.4, 8.2],
  [0.47, 2.1, 5.7],
  [0.53, 2, 5.2],
  [0.62, 2.6, 6],
  [0.72, 2.3, 5.4],
  [0.86, 1.3, 3.3],
  [0.94, 1.4, 3],
]

/** The foot from the sole, in the leg's frame: up the leg, then outward. */
const FOOT_LOCAL: readonly Point[] = [
  [-7, -1.6],
  [-1.5, -2.4],
  [0, 0],
  [0, 13],
  [-1.6, 14.5],
  [-3.6, 9],
  [-7, 3],
]
function foot(sole: Point, hip: Point): Point[] {
  const length = Math.hypot(sole[0] - hip[0], sole[1] - hip[1])
  const u: Point = [(sole[0] - hip[0]) / length, (sole[1] - hip[1]) / length]
  const out: Point = [u[1], -u[0]]
  return FOOT_LOCAL.map(([a, b]) => [
    sole[0] + u[0] * a + out[0] * b,
    sole[1] + u[1] * a + out[1] * b,
  ])
}

/** Half-widths of the head, neck and trunk, crown to groin, in head units from the crown. */
const TRUNK: ReadonlyArray<readonly [heads: number, half: number]> = [
  [0, 0],
  [0.08, 4.6],
  [0.22, 7.6],
  [0.45, 8.6],
  [0.7, 7.8],
  [0.88, 5.6],
  [0.98, 3.7],
  [1.06, 4],
  [1.22, 4.7],
  [1.32, 9],
  [1.4, 15],
  [1.55, 18.5],
  [1.85, 17],
  [2.3, 15.5],
  [2.8, 12.6],
  [3.1, 11.8],
  [3.6, 14.2],
  [4, 15.6],
  [4.3, 13],
]
const TRUNK_BOTTOM: Point = [XC, TOP + 4.5 * HEAD]

const mirror = ([x, y]: Point): Point => [2 * XC - x, y]

/** A smooth closed path through the points: Catmull-Rom, written as cubic Béziers. */
function smooth(pts: readonly Point[]) {
  const n = pts.length
  const p = (i: number) => pts[(i + n) % n]
  let d = `M${round(pts[0][0])} ${round(pts[0][1])}`
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [p(i - 1), p(i), p(i + 1), p(i + 2)]
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
    d += `C${round(c1[0])} ${round(c1[1])} ${round(c2[0])} ${round(c2[1])} ${round(p2[0])} ${round(p2[1])}`
  }
  return `${d}Z`
}

const trunkRight = TRUNK.slice(1).map(([h, half]): Point => [XC + half, TOP + h * HEAD])
const BODY = smooth([[XC, TOP], ...trunkRight, TRUNK_BOTTOM, ...trunkRight.map(mirror).reverse()])

const ARM_RIGHT = limb(SHOULDER, HAND, ARM)
const LEG_RIGHT = limb(HIP, SOLE, LEG)
const FOOT_RIGHT = foot(SOLE, HIP)

/** The limbs of each side, and the turn that takes each into the circle stance. */
const SIDES = [
  { flip: (p: Point) => p, sign: 1 },
  { flip: mirror, sign: -1 },
].map(({ flip, sign }) => ({
  arm: smooth(ARM_RIGHT.map(flip)),
  leg: smooth(LEG_RIGHT.map(flip)),
  foot: smooth(FOOT_RIGHT.map(flip)),
  shoulder: flip(SHOULDER),
  hip: flip(HIP),
  raise: sign * ARM_RAISE,
  spread: sign * LEG_SPREAD,
}))

/** The square stance: arms level to the square's sides, feet together on its base. */
function Figure({ fill }: { fill: string }) {
  return (
    <g fill={fill}>
      {SIDES.map(({ arm, leg, foot }) => (
        <g key={arm}>
          <path d={arm} />
          <path d={leg} />
          <path d={foot} />
        </g>
      ))}
      <path d={BODY} />
    </g>
  )
}

const SQUARE_PATH = `M${XC - S / 2} ${TOP}h${S}v${S}h${-S}Z`
const SQUARE_GLINT = points([
  [XC - S / 2, BASE],
  [XC - S / 2, TOP],
  [XC + S / 2, TOP],
])
const DISC_GLINT = points(Array.from({ length: 19 }, (_, i) => polar(NAVEL, R, 185 + i * 4.7)))

/**
 * Leonardo's measures across the square, an eighth of the height apart. The
 * chin, the groin and the knee are a touch brighter, and so are the shoulder
 * and the navel lines laid over them.
 */
const CANON = [
  ...Array.from({ length: 7 }, (_, i) => ({ y: TOP + (i + 1) * HEAD, key: [0, 3, 5].includes(i) })),
  { y: SHOULDER[1], key: true },
  { y: NAVEL[1], key: true },
].map((line, i) => ({
  ...line,
  style: pose({ opacity: 0.45 }, { opacity: 1 }, { delay: 80 + i * 45, duration: 700 }),
}))
const TICKS_Y = Array.from({ length: 9 }, (_, i) => TOP + i * HEAD)
const TICKS_X = Array.from({ length: 9 }, (_, i) => XC - S / 2 + i * HEAD)

/** A compass stroke tracing the circle's top on hover. */
const COMPASS_ARC = `M${points([polar(NAVEL, R + 6, 230)])}A${R + 6} ${R + 6} 0 0 1 ${points([polar(NAVEL, R + 6, 310)])}`

/** The points each stance touches, marked in gold once the circle stance is out. */
const CONTACTS: readonly Point[] = [
  CIRCLE_HAND,
  mirror(CIRCLE_HAND),
  SPREAD_SOLE,
  mirror(SPREAD_SOLE),
]

const GOLD = '#ffdd7a'

/**
 * Short Courses & Workshops, Vitruvian variant: Leonardo's proportion study
 * as a paper-cut riso print. A charcoal square and a cobalt circle share one
 * base line and overprint where they cross; the cream figure stands in the
 * square, measured by hairlines an eighth of its height apart, with a gold
 * pinhole at the navel. On hover the measures light up in turn, a compass
 * stroke traces the circle, and the circle stance swings out from the
 * shoulders and hips as a second exposure.
 */
export function WorkshopsVitruvianArt() {
  const id = useId()
  const grain = `url(#${id}grain)`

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
          <FaceGradient direction="diagonal" from="#3d3f2e" id={`${id}charcoal`} to="#161710" />
          <FaceGradient direction="diagonal" from="#2d6af2" id={`${id}cobalt`} to="#103496" />
          <clipPath id={`${id}disc`}>
            <circle cx={NAVEL[0]} cy={NAVEL[1]} r={R} />
          </clipPath>
        </defs>

        <Worktable fill={`url(#${id}table)`} />

        {/* Cast shadows: they drop further as the print lifts on hover */}
        <g
          className={styles.pose}
          fill="#2b2e16"
          opacity="0.32"
          style={pose({ x: 5, y: 6 }, { x: 9, y: 11 }, { duration: 820 })}
        >
          <path d={SQUARE_PATH} />
          <circle cx={NAVEL[0]} cy={NAVEL[1]} r={R} />
        </g>

        {/* Charcoal square, cobalt circle, and their overprint */}
        <g filter={grain}>
          <path d={SQUARE_PATH} fill={`url(#${id}charcoal)`} />
          <circle cx={NAVEL[0]} cy={NAVEL[1]} fill={`url(#${id}cobalt)`} r={R} />
          <path
            clipPath={`url(#${id}disc)`}
            d={SQUARE_PATH}
            fill="#3d3f2e"
            opacity="0.55"
            style={{ mixBlendMode: 'multiply' }}
          />
        </g>
        <g fill="none" stroke="#ffffff" strokeLinejoin="round" strokeWidth="1.15">
          <polyline points={SQUARE_GLINT} strokeOpacity="0.5" />
          <polyline points={DISC_GLINT} strokeLinecap="round" strokeOpacity="0.85" />
        </g>

        {/* Hairline geometry in cream */}
        <g fill="none" stroke={CREAM} strokeWidth="0.75">
          <path d={SQUARE_PATH} strokeOpacity="0.85" />
          <g
            className={styles.pose}
            style={pose({ opacity: 0.6 }, { opacity: 1 }, { delay: 40, duration: 700 })}
          >
            <circle cx={NAVEL[0]} cy={NAVEL[1]} r={R} strokeOpacity="0.8" />
          </g>
          <line strokeOpacity="0.22" x1={XC} x2={XC} y1={NAVEL[1] - R} y2={BASE} />
          {CANON.map(({ y, key, style }) => (
            <line
              className={styles.pose}
              key={y}
              strokeOpacity={key ? 0.42 : 0.2}
              style={style}
              x1={XC - S / 2}
              x2={XC + S / 2}
              y1={y}
              y2={y}
            />
          ))}
          <g strokeOpacity="0.6">
            {TICKS_Y.map((y, i) => (
              <line key={y} x1={XC - S / 2} x2={XC - S / 2 - (i % 4 ? 4 : 8)} y1={y} y2={y} />
            ))}
            {TICKS_X.map((x, i) => (
              <line key={x} x1={x} x2={x} y1={BASE} y2={BASE + (i % 4 ? 4 : 8)} />
            ))}
          </g>
        </g>

        {/* Compass stroke round the navel */}
        <g
          className={styles.pose}
          style={pose(
            { rotate: -60, opacity: 0 },
            { rotate: 0, opacity: 1 },
            { origin: NAVEL, delay: 120, duration: 900 },
          )}
        >
          <path
            d={COMPASS_ARC}
            fill="none"
            stroke={GOLD}
            strokeLinecap="round"
            strokeOpacity="0.9"
            strokeWidth="1"
          />
        </g>

        {/* The figure: square stance with a paper-cut edge, circle stance as a second exposure */}
        <g opacity="0.45" transform="translate(1.5 2)">
          <Figure fill="#091d59" />
        </g>
        <Figure fill={CREAM} />
        <g fill={CREAM}>
          {SIDES.map(({ arm, leg, foot, shoulder, hip, raise, spread }) => (
            <g key={arm}>
              <g
                className={styles.pose}
                style={pose(
                  { opacity: 0 },
                  { rotate: raise, opacity: 0.72 },
                  { origin: shoulder, delay: 140, duration: 900 },
                )}
              >
                <path d={arm} />
              </g>
              <g
                className={styles.pose}
                style={pose(
                  { opacity: 0 },
                  { rotate: spread, opacity: 0.72 },
                  { origin: hip, delay: 200, duration: 900 },
                )}
              >
                <path d={leg} />
                <path d={foot} />
              </g>
            </g>
          ))}
        </g>

        {/* Gold pinhole and crosshair at the navel, and the touch points */}
        <g stroke={GOLD} strokeWidth="0.75">
          <line x1={NAVEL[0] - 8} x2={NAVEL[0] + 8} y1={NAVEL[1]} y2={NAVEL[1]} />
          <line x1={NAVEL[0]} x2={NAVEL[0]} y1={NAVEL[1] - 8} y2={NAVEL[1] + 8} />
        </g>
        <circle cx={NAVEL[0]} cy={NAVEL[1]} fill={GOLD} r="1.4" />
        <g
          className={styles.pose}
          fill={GOLD}
          style={pose({ opacity: 0 }, { opacity: 1 }, { delay: 600, duration: 500 })}
        >
          {CONTACTS.map(([x, y]) => (
            <circle cx={x} cy={y} key={`${x} ${y}`} r="1.5" />
          ))}
        </g>
      </svg>
    </div>
  )
}
