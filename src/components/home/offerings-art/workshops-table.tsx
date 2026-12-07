import { points } from './primitives'

export const CREAM = '#faf7ee'

/** Cutting-mat crop marks framing the workshop table. */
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

/**
 * The olive worktable every Workshops variant is drawn on: a full-bleed
 * gradient, cream crop marks, the baseline at y 292 and the ruler under it.
 */
export function Worktable({ fill }: { fill: string }) {
  return (
    <>
      <rect fill={fill} height="1000" width="2400" x="-1000" y="-300" />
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
    </>
  )
}
