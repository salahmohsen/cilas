'use client'

import { useId } from 'react'

import styles from './offerings-art.module.css'
import { FaceGradient, points, pose, RisoGrainFilter, type Point } from './primitives'

const CREAM = '#faf7ee'

/** Cutting-mat crop marks framing the workshop print table. */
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

/** 1. Dark charcoal studio corner square (L-shaped registration rule). */
const RULE_PATH = 'M76 54H208V76H98V192H76Z'
const RULE_GLINT = points([
  [76, 192],
  [76, 54],
  [208, 54],
])
const RULE_TICKS_H = Array.from({ length: 10 }, (_, i) => 104 + i * 10)
const RULE_TICKS_V = Array.from({ length: 11 }, (_, i) => 84 + i * 10)
const RULE_POSE = pose({ x: 4, y: 4 }, { x: -4, y: -4 }, { origin: [76, 54], duration: 750 })

/** 2. Warm cream cotton rag paper proof base. */
const PAPER = { x: 102, y: 78, w: 186, h: 182 }
const PAPER_ORIGIN: Point = [PAPER.x + PAPER.w / 2, PAPER.y + PAPER.h / 2]
const PAPER_POSE = pose(
  { x: 0, y: 0, rotate: -3 },
  { x: -12, y: 9, rotate: -1 },
  { origin: PAPER_ORIGIN, delay: 30, duration: 820 },
)

/** 3. Prussian cyanotype botanical sun-print sheet. */
const PRINT = { x: 120, y: 84, w: 162, h: 156 }
const PRINT_ORIGIN: Point = [PRINT.x + PRINT.w / 2, PRINT.y + PRINT.h / 2]
const PRINT_CX = PRINT.x + PRINT.w / 2 // 201
const PRINT_POSE = pose(
  { x: -4, y: 5, rotate: 2.5, scale: 1 },
  { x: 9, y: -11, rotate: 0, scale: 1.02 },
  { origin: PRINT_ORIGIN, delay: 50, duration: 850 },
)

/**
 * 🌿 herb sprig for the white cyanotype photogram: a slender stem arching up
 * and to the right, tapering into a tip leaf, with three opposite leaf pairs
 * that shrink toward the tip. Stem and leaves share one quadratic curve.
 */
const SPRIG_STEM: [Point, Point, Point] = [
  [182, 226],
  [188, 160],
  [222, 116],
]

/** Point and heading (radians) at `t` along the sprig stem. */
function alongStem(t: number) {
  const [[x0, y0], [x1, y1], [x2, y2]] = SPRIG_STEM
  const u = 1 - t
  return {
    x: u * u * x0 + 2 * u * t * x1 + t * t * x2,
    y: u * u * y0 + 2 * u * t * y1 + t * t * y2,
    heading: Math.atan2(u * (y1 - y0) + t * (y2 - y1), u * (x1 - x0) + t * (x2 - x1)),
  }
}

/** Filled stem outline whose half-width tapers from 1.9 at the base to 0.7 at the tip. */
const SPRIG_STEM_PATH = (() => {
  const edge = (side: number) =>
    Array.from({ length: 17 }, (_, i) => {
      const t = i / 16
      const { x, y, heading } = alongStem(t)
      const half = side * (1.9 - 1.2 * t)
      return `${(x - Math.sin(heading) * half).toFixed(1)} ${(y + Math.cos(heading) * half).toFixed(1)}`
    })
  return `M${edge(1).join('L')}L${edge(-1).reverse().join('L')}Z`
})()

/** Each leaf springs from `t` on the stem, turned `spread` degrees off its heading. */
const SPRIG_LEAVES = [
  { t: 0.24, spread: 54, length: 30 },
  { t: 0.24, spread: -54, length: 30 },
  { t: 0.5, spread: 52, length: 27 },
  { t: 0.5, spread: -52, length: 27 },
  { t: 0.74, spread: 50, length: 23 },
  { t: 0.74, spread: -50, length: 23 },
  { t: 1, spread: 0, length: 21 },
].map(({ t, spread, length: l }) => {
  const { x, y, heading } = alongStem(t)
  const angle = (heading * 180) / Math.PI + spread
  const w = l * 0.4
  return {
    // Almond blade, narrow at the stem so each pair leaves a notch, tip curling toward the crown.
    d: `M0 0C${l * 0.2} ${-w} ${l * 0.62} ${-w * 1.15} ${l} ${-l * 0.1}C${l * 0.66} ${w * 0.55} ${l * 0.28} ${w * 0.6} 0 0Z`,
    transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${angle.toFixed(1)}) scale(1 ${spread < 0 ? -1 : 1})`,
  }
})

/** 4. Terracotta printmaker's brayer (ink roller) + studio fork handle. */
const BRAYER_ORIGIN: Point = [258, 250]
const BRAYER_POSE = pose(
  { x: -8, y: -4, rotate: -11 },
  { x: 8, y: 6, rotate: 0 },
  { origin: BRAYER_ORIGIN, delay: 80, duration: 820 },
)

/** 5. Sunlit ochre studio registration magnet/tack moving in tandem with the cyanotype corner. */
const TACK_CENTER: Point = [282, 86]
const TACK_POSE = pose(
  { x: -2, y: 4 },
  { x: 9, y: -11 },
  { origin: TACK_CENTER, delay: 50, duration: 850 },
)

/**
 * Short Courses & Workshops (Neon variant): a tactile hands-on craft and
 * cyanotype printmaking table on rich olive. A dark charcoal registration rule
 * frames a warm cream rag paper sheet topped with a Prussian-blue cyanotype
 * botanical sun-print, paired with a sculpted terracotta ink brayer and an
 * ochre registration pin. On hover the proof lifts cleanly with deeper shadow
 * separation while the rag sheet and brayer align into finished presentation.
 */
export function WorkshopsArt() {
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
          <FaceGradient direction="diagonal" from="#fffdf8" id={`${id}paper`} to="#e6dec8" />
          <FaceGradient direction="diagonal" from="#2d6af2" id={`${id}cyanotype`} to="#103496" />
          <FaceGradient direction="down" from="#f77142" id={`${id}brayer`} to="#bf340d" />
          <FaceGradient direction="diagonal" from="#ffdd7a" id={`${id}ochre`} to="#d18b15" />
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

        {/* 1. Charcoal studio corner registration square */}
        <g className={styles.pose} style={RULE_POSE}>
          <path d={RULE_PATH} fill="#2b2e16" opacity="0.38" transform="translate(8 10)" />
          <g filter={grain}>
            <path d={RULE_PATH} fill="#0e0f0a" transform="translate(3 3)" />
            <path d={RULE_PATH} fill={`url(#${id}charcoal)`} />
          </g>
          {/* Etched precision measurement ticks along inner square edges */}
          <g stroke={CREAM} strokeOpacity="0.58" strokeWidth="1">
            {RULE_TICKS_H.map((x, i) => (
              <line key={x} x1={x} x2={x} y1="76" y2={i % 2 ? '71' : '68'} />
            ))}
            {RULE_TICKS_V.map((y, i) => (
              <line key={y} x1="98" x2={i % 2 ? '93' : '90'} y1={y} y2={y} />
            ))}
          </g>
          <polyline
            fill="none"
            points={RULE_GLINT}
            stroke="#ffffff"
            strokeLinejoin="round"
            strokeOpacity="0.82"
            strokeWidth="1.15"
          />
        </g>

        {/* 2. Warm cream cotton rag paper proof base */}
        <g className={styles.pose} style={PAPER_POSE}>
          <rect
            fill="#2b2e16"
            height={PAPER.h}
            opacity="0.36"
            rx="2"
            width={PAPER.w}
            x={PAPER.x + 10}
            y={PAPER.y + 12}
          />
          <g filter={grain}>
            <rect
              fill="#a39b83"
              height={PAPER.h}
              rx="2"
              width={PAPER.w}
              x={PAPER.x + 3}
              y={PAPER.y + 3}
            />
            <rect
              fill={`url(#${id}paper)`}
              height={PAPER.h}
              rx="2"
              width={PAPER.w}
              x={PAPER.x}
              y={PAPER.y}
            />
          </g>
          {/* Subtle debossed printmaker's plate-mark border */}
          <rect
            fill="none"
            height={PAPER.h - 22}
            rx="1"
            stroke="#c7be9f"
            strokeOpacity="0.7"
            strokeWidth="1"
            width={PAPER.w - 22}
            x={PAPER.x + 11}
            y={PAPER.y + 11}
          />
          {/* Edition pencil signature tick marks on lower proof margin */}
          <g stroke="#7a735f" strokeOpacity="0.6" strokeWidth="1.25">
            <line
              x1={PAPER.x + 16}
              x2={PAPER.x + 38}
              y1={PAPER.y + PAPER.h - 16}
              y2={PAPER.y + PAPER.h - 16}
            />
            <line
              x1={PAPER.x + PAPER.w - 44}
              x2={PAPER.x + PAPER.w - 16}
              y1={PAPER.y + PAPER.h - 16}
              y2={PAPER.y + PAPER.h - 16}
            />
          </g>
          <polyline
            fill="none"
            points={points([
              [PAPER.x, PAPER.y + PAPER.h],
              [PAPER.x, PAPER.y],
              [PAPER.x + PAPER.w, PAPER.y],
            ])}
            stroke="#ffffff"
            strokeLinejoin="round"
            strokeOpacity="0.95"
            strokeWidth="1.2"
          />
        </g>

        {/* 3. Prussian-blue cyanotype botanical sun-print sheet */}
        <g className={styles.pose} style={PRINT_POSE}>
          {/* Cast shadow separates further as the proof lifts on hover */}
          <g
            className={styles.pose}
            style={pose({ x: 8, y: 10 }, { x: 14, y: 18 }, { delay: 50, duration: 850 })}
          >
            <rect
              fill="#1f2414"
              height={PRINT.h}
              opacity="0.34"
              rx="2"
              width={PRINT.w}
              x={PRINT.x}
              y={PRINT.y}
            />
          </g>

          <g filter={grain}>
            <rect
              fill="#091d59"
              height={PRINT.h}
              rx="2"
              width={PRINT.w}
              x={PRINT.x + 3}
              y={PRINT.y + 3}
            />
            <rect
              fill={`url(#${id}cyanotype)`}
              height={PRINT.h}
              rx="2"
              width={PRINT.w}
              x={PRINT.x}
              y={PRINT.y}
            />
          </g>

          {/* Crisp paper-white cyanotype botanical & solar sun-print photogram */}
          <g>
            {/* Solar exposure halo around the botanical crown */}
            <circle
              cx={PRINT_CX}
              cy="128"
              fill="none"
              r="28"
              stroke={CREAM}
              strokeDasharray="2 5"
              strokeOpacity="0.6"
              strokeWidth="1.1"
            />
            {/* 🌿 herb sprig: tapering stem, three opposite leaf pairs, tip leaf */}
            <g fill={CREAM}>
              <path d={SPRIG_STEM_PATH} />
              {SPRIG_LEAVES.map((leaf) => (
                <path d={leaf.d} key={leaf.transform} transform={leaf.transform} />
              ))}
            </g>
            {/* Inner thin exposure frame */}
            <rect
              fill="none"
              height={PRINT.h - 14}
              stroke={CREAM}
              strokeOpacity="0.35"
              strokeWidth="1"
              width={PRINT.w - 14}
              x={PRINT.x + 7}
              y={PRINT.y + 7}
            />
          </g>

          {/* Razor-sharp white top-left glint outside grain */}
          <polyline
            fill="none"
            points={points([
              [PRINT.x, PRINT.y + PRINT.h],
              [PRINT.x, PRINT.y],
              [PRINT.x + PRINT.w, PRINT.y],
            ])}
            stroke="#ffffff"
            strokeLinejoin="round"
            strokeOpacity="0.92"
            strokeWidth="1.25"
          />
        </g>

        {/* 4. Tactile terracotta printmaker's brayer (ink roller) */}
        <g className={styles.pose} style={BRAYER_POSE}>
          {/* Grounded shadow */}
          <g fill="#2b2e16" opacity="0.4" transform="translate(7 9)">
            <rect height="30" rx="9" width="88" x="224" y="235" />
            <rect height="11" rx="5.5" width="42" x="178" y="244.5" />
          </g>

          {/* Charcoal metal yoke & turned handle */}
          <g filter={grain}>
            <path
              d="M218 250H226M222 239V261"
              stroke="#1b1c15"
              strokeLinecap="round"
              strokeWidth="4.5"
            />
            <rect fill="#0e0f0a" height="12" rx="6" width="42" x="180" y="246" />
            <rect fill={`url(#${id}charcoal)`} height="12" rx="6" width="42" x="178" y="244" />

            {/* Sculpted terracotta ink roller barrel */}
            <rect fill="#7d1f05" height="30" rx="9" width="88" x="227" y="238" />
            <rect fill={`url(#${id}brayer)`} height="30" rx="9" width="88" x="224" y="235" />
          </g>

          {/* Specular white highlight along the top curve of the roller drum & handle */}
          <line
            stroke="#ffffff"
            strokeLinecap="round"
            strokeOpacity="0.88"
            strokeWidth="1.6"
            x1="233"
            x2="303"
            y1="241"
            y2="241"
          />
          <line
            stroke="#ffffff"
            strokeLinecap="round"
            strokeOpacity="0.55"
            strokeWidth="1"
            x1="184"
            x2="212"
            y1="247"
            y2="247"
          />
        </g>

        {/* 5. Sunlit ochre studio registration pin / tack */}
        <g className={styles.pose} style={TACK_POSE}>
          <circle
            cx={TACK_CENTER[0] + 4}
            cy={TACK_CENTER[1] + 6}
            fill="#2b2e16"
            opacity="0.42"
            r="11"
          />
          <g filter={grain}>
            <circle cx={TACK_CENTER[0] + 2} cy={TACK_CENTER[1] + 2} fill="#7d5007" r="11" />
            <circle cx={TACK_CENTER[0]} cy={TACK_CENTER[1]} fill={`url(#${id}ochre)`} r="11" />
          </g>
          <circle cx={TACK_CENTER[0]} cy={TACK_CENTER[1]} fill="#fff9e6" opacity="0.85" r="3" />
          <path
            d={`M${TACK_CENTER[0] - 8} ${TACK_CENTER[1] - 6}A11 11 0 0 1 ${TACK_CENTER[0] + 4} ${TACK_CENTER[1] - 10}`}
            fill="none"
            stroke="#ffffff"
            strokeLinecap="round"
            strokeOpacity="0.92"
            strokeWidth="1.2"
          />
        </g>
      </svg>
    </div>
  )
}
