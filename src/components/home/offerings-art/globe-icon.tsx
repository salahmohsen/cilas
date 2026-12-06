'use client'

import { useReducedMotion } from 'motion/react'
import { useEffect, useRef } from 'react'

import { useCardHover } from './primitives'

const RADIUS = 16
const DEGREES_PER_SECOND = 90
/** Three meridians 60° apart look the same every 60°, so the globe rests on any multiple. */
const PERIOD = 60
const MERIDIANS = [0, 60, 120]
const PARALLELS = [-35, 0, 35]
const PITCH = 20
const ROLL = -25
const SAMPLES = 60

const rad = (deg: number) => (deg * Math.PI) / 180
const round = (n: number) => Math.round(n * 100) / 100

type Vec = readonly [number, number, number]

/** Great circles through the poles, then circles of latitude, as functions of an angle. */
const CIRCLES: Array<(t: number) => Vec> = [
  ...MERIDIANS.map((lon) => (t: number): Vec => [
    RADIUS * Math.cos(t) * Math.sin(rad(lon)),
    -RADIUS * Math.sin(t),
    RADIUS * Math.cos(t) * Math.cos(rad(lon)),
  ]),
  ...PARALLELS.map((lat) => (t: number): Vec => [
    RADIUS * Math.cos(rad(lat)) * Math.sin(t),
    -RADIUS * Math.sin(rad(lat)),
    RADIUS * Math.cos(rad(lat)) * Math.cos(t),
  ]),
]

/** Turn by `yaw` about the poles, then tip toward the viewer and roll by `tilt` of the way. */
function pose([x, y, z]: Vec, yaw: number, tilt: number): Vec {
  const a = rad(yaw)
  const x1 = x * Math.cos(a) + z * Math.sin(a)
  const z1 = -x * Math.sin(a) + z * Math.cos(a)
  const p = rad(PITCH * tilt)
  const y2 = y * Math.cos(p) - z1 * Math.sin(p)
  const z2 = y * Math.sin(p) + z1 * Math.cos(p)
  const r = rad(ROLL * tilt)
  return [x1 * Math.cos(r) - y2 * Math.sin(r), x1 * Math.sin(r) + y2 * Math.cos(r), z2]
}

/** The globe's lines split into the near half and the far half. */
function globePaths(yaw: number, tilt: number) {
  const paths = { front: '', back: '' }
  for (const circle of CIRCLES) {
    let previous = pose(circle(0), yaw, tilt)
    let side: keyof typeof paths | null = null
    for (let i = 1; i <= SAMPLES; i++) {
      const next = pose(circle((i / SAMPLES) * 2 * Math.PI), yaw, tilt)
      const here = previous[2] + next[2] >= 0 ? 'front' : 'back'
      if (here !== side) paths[here] += `M${round(previous[0])} ${round(previous[1])}`
      paths[here] += `L${round(next[0])} ${round(next[1])}`
      side = here
      previous = next
    }
  }
  return paths
}

const REST = globePaths(0, 0)

/**
 * The title's mark: a wireframe globe. On hover anywhere on the card it tips
 * toward the viewer and turns, and its far lines fade; on leave it turns on to
 * the next rest pose and stands up again.
 */
export function GlobeIcon({ className }: { className?: string }) {
  const ref = useRef<SVGSVGElement>(null)
  const front = useRef<SVGPathElement>(null)
  const back = useRef<SVGPathElement>(null)
  const turn = useRef({ yaw: 0, tilt: 0 })
  const hovered = useCardHover(ref)
  const reduced = useReducedMotion()

  useEffect(() => {
    const state = turn.current
    if (reduced || (!hovered && state.yaw === 0 && state.tilt === 0)) return
    let last = performance.now()
    let frame = requestAnimationFrame(function tick(now) {
      const dt = Math.min((now - last) / 1000, 0.05)
      last = now
      if (hovered) {
        state.yaw = (state.yaw + DEGREES_PER_SECOND * dt) % PERIOD
        state.tilt += (1 - state.tilt) * (1 - Math.exp(-dt / 0.16))
      } else {
        const rest = state.yaw > 0 ? PERIOD : 0
        state.yaw += (rest - state.yaw) * (1 - Math.exp(-dt / 0.14))
        state.tilt -= state.tilt * (1 - Math.exp(-dt / 0.14))
        if (rest - state.yaw < 0.05 && state.tilt < 0.002) {
          state.yaw = 0
          state.tilt = 0
        }
      }
      const paths = globePaths(state.yaw, state.tilt)
      front.current?.setAttribute('d', paths.front)
      back.current?.setAttribute('d', paths.back)
      back.current?.setAttribute('opacity', `${1 - state.tilt}`)
      if (hovered || state.tilt > 0) frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
  }, [hovered, reduced])

  return (
    <svg
      aria-hidden
      className={className}
      fill="none"
      overflow="visible"
      ref={ref}
      stroke="currentColor"
      strokeWidth="1"
      viewBox="-17 -17 34 34"
    >
      <circle r={RADIUS} vectorEffect="non-scaling-stroke" />
      <path d={REST.back} ref={back} vectorEffect="non-scaling-stroke" />
      <path d={REST.front} ref={front} vectorEffect="non-scaling-stroke" />
    </svg>
  )
}
