import BoringAvatar from 'boring-avatars'
import type { SVGProps } from 'react'

/**
 * Default Beam avatar palette drawn from the home offering illustrations.
 * Ordered as a 6-color rich/light cycle because boring-avatars Beam pairs
 * wrapperColor = colors[i] with backgroundColor = colors[(i + 13) % 6] = colors[(i + 1) % 6],
 * so every head sits on its light or rich neighbour and never on a muddy match.
 */
export const AVATAR_COLORS = [
  '#0057ff', // cobalt (Bridge, cyanotype)
  '#f2efe6', // warm cream paper (Labs, Workshops)
  '#757c46', // olive moss (Workshops table)
  '#f5c062', // ochre gold (Labs, Thematic, Bridge sun)
  '#e6340c', // vermilion (Thematic, Labs)
  '#c4dcff', // pale sky blue (Bridge)
]

type Props = Omit<SVGProps<SVGSVGElement>, 'name'> & { seed: string }

/** A local Beam portrait, stable across names, locales, and surfaces. */
export function AvatarFallback({ seed, ...props }: Props) {
  return (
    <BoringAvatar
      name={seed.trim() || 'anonymous'}
      variant="beam"
      colors={AVATAR_COLORS}
      size="100%"
      square
      preserveAspectRatio="xMidYMid slice"
      {...props}
    />
  )
}
