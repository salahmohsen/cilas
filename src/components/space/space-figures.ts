import { WRITING_FIGURES } from '@/components/riso-tile'
import type { SpaceKind } from '@/lib/spaces'

/** A space without a cover prints the public site's tile on bare paper, with one figure per kind. */
export const SPACE_FIGURES: Record<SpaceKind, string> = {
  community: WRITING_FIGURES.vermilion,
  cohort: WRITING_FIGURES.cobalt,
  course: WRITING_FIGURES.olive,
}
