import { detailPath } from '@/lib/paths'

/** What a space's menu offers one reader. */
export type SpaceMenuFacts = {
  /** Participation and the space settings are the moderators'. */
  moderator: boolean
  coursePage: string | null
  /** The course page the study partners read, or null when the space has no AI buttons. */
  studyPath: string | null
}

/** A course space links to its course page, and gives the same page to the study partners when its AI buttons are on. */
export const spaceMenuPages = (courseSlug: string | null, ai: boolean, locale: string) => {
  const coursePage = courseSlug ? detailPath('courses', courseSlug, locale) : null
  return { coursePage, studyPath: ai ? coursePage : null }
}

/** The panels that a space's menu opens. */
export const SPACE_PANELS = ['about', 'participation', 'settings'] as const
export type SpacePanel = (typeof SPACE_PANELS)[number]
