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
const PRINT_POSE = pose(
  { x: -4, y: 5, rotate: 2.5, scale: 1 },
  { x: 9, y: -11, rotate: 0, scale: 1.02 },
  { origin: PRINT_ORIGIN, delay: 50, duration: 850 },
)

/**
 * 🌿 herb sprig for the white cyanotype photogram, traced with potrace from the
 * flat-vector herb icon: a curved stem with a flared base and five broad,
 * pointed leaves. One filled outline, in card coordinates, centered in PRINT.
 */
const SPRIG_PATH =
  'M251.3 103.3C224 105.8 209.2 119.1 209.2 141.1C209.2 143 209.1 144.5 208.9 144.6C207.7 145.3 200.8 153.5 197.6 158C195.4 161 195.4 161 195.3 157.8C195.3 156.4 195.3 156.3 196.6 154.8C202.4 147.8 204.2 137.9 201.9 126.8C199.8 117.1 192.5 106.2 190.1 109.1C178 123.5 177.7 149.3 189.6 156.3C191 157.1 191 157.3 191 163.2C191 168.2 191 168.2 188.9 172.2C187.7 174.5 186 178.1 185 180.3C184.1 182.5 183.2 184.4 183.1 184.5C182.3 185.4 180.4 179.4 180.7 176.7C183.5 149.6 172.3 130.3 150.3 124.5C144 122.8 142.9 123.4 144 127.9C144.8 131.2 145 133.1 145.5 141C147.2 167.2 155.8 181.3 171.1 182.7C176.1 183.2 175.7 183.1 176.7 184.5C178.2 186.5 179.4 189.7 179.5 191.7C179.6 197.4 164.6 209.3 157.1 209.3C153.5 209.3 153 209.4 152.6 210.7C151.6 214.4 154.5 219.4 158.6 220.7C160.2 221.2 160.2 221.2 161.9 218.4C163.1 216.4 163.2 216.3 165 215.4C173.5 211.2 179.1 206.2 184 198.7C186.4 194.9 195.1 193 196.5 195.9C196.6 196.1 197.2 197.3 197.8 198.6C204.9 213.4 226.3 214.5 252.1 201.3C260 197.3 260.2 196.7 253.9 192.6C231.5 177.7 211.5 176.1 198.8 188.1C197.1 189.8 197.1 189.8 194.8 189.5C193.2 189.3 192.1 189.3 190.8 189.5C189.9 189.6 189 189.7 189 189.6C188.9 189.6 192.2 181 194.4 175.4C196.1 171.5 196 171.6 199 170.5C203.7 168.7 208 168.2 209.6 169.3C222.2 177.4 241.1 173.1 257.2 158.7C258.9 157.1 258.8 156.9 255.7 155.4C236.3 146.3 217.8 148.9 209.1 162C208.3 163.2 207.6 164.2 207.6 164.2C207.6 164.2 206 164.5 204 164.8C202.1 165.2 200.2 165.5 199.8 165.6C198.2 165.9 204.9 156 210.7 149.4C212.9 146.9 212.9 146.9 217.8 146.8C237.4 146.3 253.3 129.9 257.3 106.1C257.9 102.7 258 102.7 251.3 103.3Z'

/** 4. Sunlit ochre studio registration magnet/tack moving in tandem with the cyanotype corner. */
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
 * botanical sun-print, pinned with an ochre registration tack. On hover the
 * proof lifts cleanly with deeper shadow separation while the rag sheet aligns
 * into finished presentation.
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

          {/* Crisp paper-white cyanotype botanical sun-print photogram */}
          <g>
            {/* 🌿 herb sprig silhouette */}
            <path d={SPRIG_PATH} fill={CREAM} />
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

        {/* 4. Sunlit ochre studio registration pin / tack */}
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
