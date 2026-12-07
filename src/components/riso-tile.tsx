import type { ReactNode } from 'react'

import { CardNoise } from '@/components/home/offerings-art/primitives'

/** The risograph inks a tile prints in. Obsidian turns warm graphite in the dark theme. */
export type RisoInk = 'cobalt' | 'vermilion' | 'olive' | 'obsidian'

/** The ink a course type's tile prints in (by its lower-case value), so neighbouring types differ. */
export const TYPE_INKS: Record<string, RisoInk> = {
  core: 'cobalt',
  thematic: 'vermilion',
  lab: 'obsidian',
  workshop: 'olive',
  short: 'cobalt',
}

/** Five columns and a baseline at two thirds. */
const GRID = 'M80 0V300M160 0V300M240 0V300M320 0V300M0 200H400'

/**
 * A cover for a card without a photograph: a flat risograph ink with the
 * offering cards' film grain, a hairline inset frame, a faint column grid and
 * an optional line figure, the label at the top and the foot at the bottom, in
 * white. `children` sit over the tile (a centred mark).
 */
export function RisoTile({
  children,
  figure,
  foot,
  ink,
  label,
}: {
  children?: ReactNode
  figure?: string
  foot?: ReactNode
  ink: RisoInk
  label: ReactNode
}) {
  return (
    <span className="pub-writing-tile" data-ink={ink}>
      <svg
        aria-hidden
        className="pub-writing-art"
        fill="none"
        preserveAspectRatio="xMidYMid slice"
        stroke="#fff"
        viewBox="0 0 400 300"
      >
        <path d={GRID} strokeOpacity="0.1" vectorEffect="non-scaling-stroke" />
        {figure ? <path d={figure} strokeOpacity="0.48" vectorEffect="non-scaling-stroke" /> : null}
      </svg>
      <CardNoise />
      {children}
      <span className="pub-writing-tile-label">
        <span aria-hidden className="pub-writing-tile-glyph" />
        <span className="min-w-0 truncate">{label}</span>
      </span>
      {foot ? <span className="pub-writing-tile-year">{foot}</span> : null}
    </span>
  )
}
