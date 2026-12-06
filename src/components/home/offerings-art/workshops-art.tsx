'use client'

import { useId, type ReactNode } from 'react'

import { FaceGradient, points, pose, RisoGrainFilter, type Point } from './primitives'
import styles from './offerings-art.module.css'

const CREAM = '#faf7ee'
const INK = '#1f2016'
const TERRACOTTA = '#c8502a'

/** A panel as printed, before it is folded: every print is drawn in these units. */
const PANEL = { width: 64, height: 150 }
/** The foot of the folds nearest the viewer; the far folds stand `RISE` higher. */
const BASE = 246
const RISE = 27
/** How wide each panel looks, folded shut, by how it faces the light. */
const WIDTH = { lit: 51.3, shaded: 16.5 }
/** How much wider each panel grows when the zine opens. */
const OPENS = { lit: 1.22, shaded: 2.5 }
/** Where the zine stands: left of centre, so its shadow balances it. */
const CENTER = 190
/** Where the cast shadow of a panel's top lands, from its foot. */
const CAST: Point = [63, 24]

/** Thin lines of type, from `y` down. */
const rules = (y: number, widths: number[], fill: string) =>
  widths.map((width, i) => (
    <rect fill={fill} height="1.5" key={i} width={width} x="8" y={y + i * 6} />
  ))

/**
 * The five panels, left to right. Lit panels turn to the top-left light and
 * stand cream; shaded ones turn away and stand in deep olive, until the zine
 * opens and the light reaches them.
 */
const PANELS: Array<{ light: keyof typeof WIDTH; print: ReactNode }> = [
  {
    light: 'lit',
    print: (
      <>
        <rect fill={TERRACOTTA} height="8" width="48" x="8" y="12" />
        <circle cx="32" cy="62" fill={INK} r="18" />
        <circle cx="32" cy="62" fill={CREAM} r="6" />
        {rules(104, [48, 40, 30], INK)}
        <rect fill={TERRACOTTA} height="8" width="8" x="8" y="132" />
      </>
    ),
  },
  {
    light: 'shaded',
    print: <g opacity="0.45">{rules(20, [48, 36, 44, 28, 40, 24], CREAM)}</g>,
  },
  {
    light: 'lit',
    print: (
      <>
        {rules(14, [48, 34], INK)}
        <path d="M8 74A24 24 0 0 1 56 74Z" fill={INK} />
        <rect fill={TERRACOTTA} height="56" width="5" x="29.5" y="80" />
      </>
    ),
  },
  {
    light: 'shaded',
    print: (
      <g fill={CREAM} opacity="0.5">
        <circle cx="32" cy="40" r="10" />
        {rules(100, [48, 40, 44, 30], CREAM)}
      </g>
    ),
  },
  {
    light: 'lit',
    print: (
      <>
        <circle cx="32" cy="46" fill={TERRACOTTA} r="20" />
        {rules(84, [48, 42, 46, 26], INK)}
        <rect fill={INK} height="10" width="48" x="8" y="128" />
      </>
    ),
  },
]

/** Each fold's foot, shut: near and far by turns, so the panels zigzag. */
const SHUT_WIDTH = PANELS.reduce((sum, { light }) => sum + WIDTH[light], 0)
const FOLDS = PANELS.reduce<Point[]>(
  (folds, { light }, i) => {
    const [x] = folds[folds.length - 1]
    return [...folds, [x + WIDTH[light], i % 2 ? BASE : BASE - RISE]]
  },
  [[CENTER - SHUT_WIDTH / 2, BASE]],
)

/**
 * Opening widens each panel about its left fold and slides it so its left
 * fold meets the right fold of the panel before. Both run on one curve, so
 * the folds stay joined on every frame, and the zine stays centred.
 */
const OPEN_WIDTH = PANELS.reduce((sum, { light }) => sum + WIDTH[light] * OPENS[light], 0)
const SLIDES = PANELS.reduce<number[]>(
  (slides, { light }) => [...slides, slides[slides.length - 1] + WIDTH[light] * (OPENS[light] - 1)],
  [(SHUT_WIDTH - OPEN_WIDTH) / 2],
)

/** The affine that lays a flat panel onto its place between two folds. */
const fold = ([x0, y0]: Point, [x1, y1]: Point) =>
  `matrix(${(x1 - x0) / PANEL.width} ${(y1 - y0) / PANEL.width} 0 1 ${x0} ${y0 - PANEL.height})`

const SHADOW = [...FOLDS, ...FOLDS.toReversed().map(([x, y]): Point => [x + CAST[0], y + CAST[1]])]

/**
 * Short courses and workshops: a concertina zine standing on an olive table,
 * five printed panels lit from the top left, its shadow cast long to the
 * lower right. On hover it unfolds wide: the shaded panels turn into the
 * light and show their spread, and the shadow stretches with it.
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
          <FaceGradient direction="diagonal" from={CREAM} id={`${id}lit`} to="#e6e2cf" />
          <FaceGradient direction="diagonal" from="#484d2a" id={`${id}shaded`} to="#2d301a" />
          <FaceGradient direction="diagonal" from="#a8af74" id={`${id}opened`} to="#8d945b" />
        </defs>
        <g
          className={styles.pose}
          style={pose({}, { scale: [OPEN_WIDTH / SHUT_WIDTH, 1] }, { origin: [CENTER, BASE] })}
        >
          <polygon fill="#2d301a" opacity="0.4" points={points(SHADOW)} />
        </g>
        {PANELS.map(({ light, print }, i) => (
          <g
            className={styles.pose}
            key={i}
            style={pose({}, { x: SLIDES[i], scale: [OPENS[light], 1] }, { origin: FOLDS[i] })}
          >
            <g transform={fold(FOLDS[i], FOLDS[i + 1])}>
              <g filter={`url(#${id}grain)`}>
                <rect fill={`url(#${id}${light})`} {...PANEL} />
                {light === 'shaded' && (
                  <rect
                    className={styles.pose}
                    fill={`url(#${id}opened)`}
                    style={pose({ opacity: 0 }, { opacity: 0.92 })}
                    {...PANEL}
                  />
                )}
                {print}
              </g>
              <polyline
                fill="none"
                points={points(
                  light === 'lit'
                    ? [
                        [0, PANEL.height],
                        [0, 0],
                        [PANEL.width, 0],
                      ]
                    : [
                        [0, 0],
                        [PANEL.width, 0],
                      ],
                )}
                stroke="#ffffff"
                strokeLinejoin="round"
                strokeOpacity="0.9"
                strokeWidth="1"
                vectorEffect="non-scaling-stroke"
              />
            </g>
          </g>
        ))}
      </svg>
    </div>
  )
}
