export const BRIDGE_PATH = '/study/bridge'
/** The Bridge programme's picture, and the cover of a portal card that has none of its own. */
export const BRIDGE_COVER = '/assets/images/bridge-studio-drawing.webp'
export const BRIDGE_APPLY_PATH = `${BRIDGE_PATH}/apply`

// Next tags route patterns with the groups from the app directory.
const SITE_SEGMENT = '/(frontend)/[locale]/(site)'

export const PUBLIC_LAYOUT_PATTERNS = {
  article: `${SITE_SEGMENT}/articles/[slug]`,
  bridgeApply: `${SITE_SEGMENT}${BRIDGE_APPLY_PATH}`,
  bridgeYear: `${SITE_SEGMENT}${BRIDGE_PATH}/[year]`,
  course: `${SITE_SEGMENT}/study/[slug]`,
  person: `${SITE_SEGMENT}/people/[slug]`,
  contact: `${SITE_SEGMENT}/contact`,
} as const

/** The pages that show programmes, courses and their cycles: home, Open for registration and the Bridge. */
const PROGRAMME_LISTS = ['', '/apply', BRIDGE_PATH, BRIDGE_APPLY_PATH] as const

/**
 * What each collection shows on the public site, and so what a save drops from
 * the cache: its detail page (under the current and the previous slug), the
 * pages that list it (per language), fixed paths, route patterns and the
 * shared list cache tag.
 */
const ROUTES: Record<
  string,
  {
    detail?: (slug: string) => string
    /** Pages under the detail page that show the same document. */
    detailChildren?: readonly string[]
    lists?: readonly string[]
    fixed?: readonly string[]
    layouts?: readonly string[]
    tag?: boolean
  }
> = {
  courses: {
    detail: (slug) => `/study/${slug}`,
    detailChildren: ['/apply', '/llms.txt'],
    lists: PROGRAMME_LISTS,
    fixed: ['/sitemap.xml', '/llms.txt', '/llms-full.txt'],
    layouts: [PUBLIC_LAYOUT_PATTERNS.bridgeYear, PUBLIC_LAYOUT_PATTERNS.person],
    tag: true,
  },
  articles: {
    detail: (slug) => `/articles/${slug}`,
    lists: ['', '/articles'],
    fixed: ['/sitemap.xml', '/llms.txt', '/llms-full.txt'],
    layouts: [PUBLIC_LAYOUT_PATTERNS.article],
  },
  programmes: {
    lists: PROGRAMME_LISTS,
    fixed: ['/sitemap.xml'],
    layouts: [PUBLIC_LAYOUT_PATTERNS.bridgeYear],
  },
  forms: {
    lists: ['', '/contact', BRIDGE_APPLY_PATH],
  },
  events: {
    detail: (slug) => `/events/${slug}`,
    lists: ['', '/events', '/calendar', '/signed-in'],
    fixed: ['/sitemap.xml'],
    tag: true,
  },
  people: { detail: (slug) => `/people/${slug}`, tag: true },
  cycles: {
    lists: PROGRAMME_LISTS,
    layouts: [PUBLIC_LAYOUT_PATTERNS.bridgeYear, PUBLIC_LAYOUT_PATTERNS.course],
    tag: true,
  },
  places: { tag: true },
  media: { tag: true },
}

/**
 * The cache tag of the lists built from courses, cycles, people, places,
 * events and media (study, calendar, fellows). The string is kept as it was
 * when only courses fed it.
 */
export const PUBLIC_LISTS_TAG = 'courses'

/** Where a document lives, without the site language. */
const pagePath = (collection: string, slug: string): string | null =>
  ROUTES[collection]?.detail?.(slug) ?? null

/**
 * Where a document lives on the public site, or null when its collection has
 * no page yet. Add a line to `pagePath` as each frontend route lands. Every
 * public URL carries a site language (ADR 0006); without `locale` the path is
 * returned bare, for callers that add the language themselves.
 */
export const pathOf = (
  collection: string,
  doc: { slug?: string | null },
  locale?: string,
): string | null => {
  if (!doc.slug) return null
  const path = pagePath(collection, doc.slug)
  return path && locale ? `/${locale}${path}` : path
}

/** A known public route, including optional child pages. */
export const detailPath = (
  collection: 'courses' | 'articles' | 'events' | 'people',
  slug: string,
  locale?: string,
  child?: string,
): string => `${locale ? `/${locale}` : ''}${pagePath(collection, slug)}${child ? `/${child}` : ''}`

export const revalidationOf = (
  collection: string,
  locales: readonly string[],
  doc: { slug?: string | null },
  previousDoc?: { slug?: string | null } | null,
) => {
  const route = ROUTES[collection]
  const paths = new Set<string>(route?.fixed)
  for (const locale of locales) {
    for (const list of route?.lists ?? []) paths.add(`/${locale}${list}`)
    for (const source of [doc, previousDoc]) {
      const path = source ? pathOf(collection, source, locale) : null
      if (!path) continue
      paths.add(path)
      for (const child of route?.detailChildren ?? []) paths.add(`${path}${child}`)
    }
  }
  return { paths: [...paths], layouts: route?.layouts ?? [], tag: Boolean(route?.tag) }
}

/** A Bridge year's page: `/study/bridge/2024-2025` for `bridge-programme-2024-2025`. */
export const bridgeYearPath = (slug: string) =>
  `${BRIDGE_PATH}/${slug.replace(/^bridge-programme-/, '')}`
/** The programme slug a year's page names. */
export const bridgeSlugOf = (year: string) => `bridge-programme-${year}`

/** The span and optional city encoded in a Bridge programme slug. */
export const bridgeYearParts = (slug: string) => {
  const [, span = slug, place] = /^bridge-programme-(\d{4}-\d{4})(?:-(.+))?$/.exec(slug) ?? []
  return { span, place }
}
