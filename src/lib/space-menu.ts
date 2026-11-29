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

/** The panels of a space page that its menu opens. */
export const SPACE_PANELS = ['about', 'participation', 'settings'] as const
export type SpacePanel = (typeof SPACE_PANELS)[number]

/** The search param that opens a space page with one of its panels, for a menu on another page. */
export const SPACE_PANEL_PARAM = 'panel'

export const spacePanelOf = (value: string | null): SpacePanel | null =>
  SPACE_PANELS.find((panel) => panel === value) ?? null

/** The space page at `href` with `panel` open. */
export const spacePanelHref = (href: string, panel: SpacePanel) =>
  `${href}?${new URLSearchParams({ [SPACE_PANEL_PARAM]: panel })}`
