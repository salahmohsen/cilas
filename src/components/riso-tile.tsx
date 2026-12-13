import type { ReactNode } from 'react'

import { CardNoise } from '@/components/home/offerings-art/primitives'

/** The risograph inks a tile prints in, or `paper` for none. Obsidian turns warm graphite in the dark theme. */
export type RisoInk = 'cobalt' | 'vermilion' | 'olive' | 'obsidian' | 'paper'

/** The ink a course type's tile prints in (by its lower-case value), so neighbouring types differ. */
export const TYPE_INKS: Record<string, RisoInk> = {
  core: 'cobalt',
  thematic: 'vermilion',
  lab: 'obsidian',
  workshop: 'olive',
  short: 'cobalt',
}

/** The inks an article tile without a cover prints in, in turn; Cobalt leads. */
export const WRITING_INKS = ['cobalt', 'vermilion', 'olive'] as const
export type WritingInk = (typeof WRITING_INKS)[number]

/** Each writing ink's line figure. */
export const WRITING_FIGURES: Record<WritingInk, string> = {
  // Five folios stacked, seen from above at an angle, the top one folded.
  cobalt: [
    'M250 92L330 132L250 172L170 132Z',
    'M210 112L290 152',
    ...[8, 16, 24, 32].map((y) => `M170 ${132 + y}L250 ${172 + y}L330 ${132 + y}`),
    'M170 132V164M250 172V204M330 132V164',
  ].join(''),
  // A library arch in three steps, shelves inside the smallest.
  vermilion: [
    ...[84, 64, 44].map(
      (r) => `M${250 - r} 236V${200 - r * 0.6}A${r} ${r} 0 0 1 ${250 + r} ${200 - r * 0.6}V236`,
    ),
    'M156 236H344M148 246H352M140 256H360',
    'M206 184H294M206 208H294',
  ].join(''),
  // An open book from the front, lines of text on each page.
  olive: [
    'M250 104V232',
    'M250 104Q206 90 162 104V232Q206 218 250 232',
    'M250 104Q294 90 338 104V232Q294 218 250 232',
    ...[128, 148, 168, 188].map(
      (y) => `M176 ${y}Q206 ${y - 8} 236 ${y}M264 ${y}Q294 ${y - 8} 324 ${y}`,
    ),
  ].join(''),
}

/** Five columns and a baseline at two thirds. */
const GRID = 'M80 0V300M160 0V300M240 0V300M320 0V300M0 200H400'

/**
 * A cover for a card without a photograph: a flat risograph ink with the
 * offering cards' film grain, a hairline inset frame, a faint column grid and
 * an optional line figure, an optional label at the top and the foot at the
 * bottom, in white. `children` sit over the tile (a centred mark).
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
  label?: ReactNode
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
      {label ? (
        <span className="pub-writing-tile-label">
          <span aria-hidden className="pub-writing-tile-glyph" />
          <span className="min-w-0 truncate">{label}</span>
        </span>
      ) : null}
      {foot ? <span className="pub-writing-tile-year">{foot}</span> : null}
    </span>
  )
}
