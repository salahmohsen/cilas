import { BRIDGE_PATH } from '@/lib/paths'
import { type Locale, otherLocale } from '@/i18n/routing'
import { relId, relation as obj } from '@/lib/relation'
import { bridgeYearPath } from '@/lib/paths'
import { listSeparator } from '@/lib/locale-format'
import type { Payload, Where } from 'payload'

import { siteTiers } from '@/access'
import { listBridgeYears } from '@/api/programmes.api'
import { getStudyIndex } from '@/api/study-index'
import { registrationStatus } from '@/lib/registration'
import { mediaImage, type MediaImage } from '@/lib/media-image'
import { plainText } from '@/lib/plaintext'
import type { Article, Media, Press, SiteSetting } from '@/payload-types'

export type HomeHeroDescription = NonNullable<NonNullable<SiteSetting['hero']>['description']>

/** The hero's description in this language; null when the editors left it blank. */
export const getHomeHero = async (payload: Payload, locale: Locale) => {
  const settings = await payload.findGlobal({
    slug: 'site-settings',
    depth: 0,
    locale,
    fallbackLocale: false,
    select: { hero: true },
  })
  const description = settings.hero?.description
  return {
    description: description && plainText({ data: description }).trim() ? description : null,
  }
}

/** Something people can register for today: a programme or a course. */
export type OpenItem = {
  kind: 'programme' | 'course'
  title: string
  href: string
  /** What it is and when: "Thematic Course · Fall 2026, Cairo". */
  sublabel?: string
  /** What it is: its course type's name; unset for a programme. */
  type?: string
  /** Its course type's value ("thematic", "lab"), the same in every language. */
  courseType?: string
  /** When and where: "Fall 2026, Cairo". */
  when?: string
  /** Who teaches it. */
  fellows?: string[]
  image?: MediaImage
  /** The last day to register (YYYY-MM-DD), when there is one. */
  deadline?: string
}

/**
 * Everything open for registration now, programmes first, then courses by
 * the nearest deadline. Courses come from the study index, which follows
 * deadlines every few minutes: public ones, and community ones for a
 * signed-in `reader`. Owner-only courses never show.
 */
export const getOpenNow = async (
  payload: Payload,
  locale: Locale,
  reader: unknown = null,
): Promise<OpenItem[]> => {
  const [index, { docs: programmes }, years] = await Promise.all([
    getStudyIndex(locale, siteTiers(reader)),
    payload.find({
      collection: 'programmes',
      where: {
        and: [
          { _status: { equals: 'published' } },
          { 'registration.method': { in: ['form', 'external'] } },
        ],
      },
      sort: '-slug',
      limit: 20,
      depth: 1,
      locale,
      fallbackLocale: 'en',
      select: {
        title: true,
        slug: true,
        kind: true,
        tagline: true,
        cover: true,
        registration: true,
      },
    }),
    listBridgeYears(payload, locale),
  ])

  const programmeItems = programmes.flatMap((p): OpenItem[] => {
    if (registrationStatus(p.registration) !== 'open') return []
    // A Bridge year has its own page (the latest at /study/bridge); other programmes apply where registration points.
    const href =
      p.kind === 'bridge' && p.slug
        ? years[0]?.slug === p.slug
          ? BRIDGE_PATH
          : bridgeYearPath(p.slug)
        : (p.registration?.url ?? null)
    if (!href) return []
    const cover = obj<Media>(p.cover)
    return [
      {
        kind: 'programme',
        title: p.title,
        href,
        // Without its own cover the poster shows the CILAS mark.
        image: mediaImage(cover),
        deadline: p.registration?.deadline?.slice(0, 10),
      },
    ]
  })

  const courseItems = index
    .filter((c) => c.facets.registration?.[0]?.value === 'open')
    .map((c): OpenItem => ({
      kind: 'course',
      title: c.title,
      // The index keeps the language in its paths; links here add it themselves.
      href: c.href.replace(/^\/(en|ar)(?=\/)/, ''),
      sublabel: c.sublabel,
      type: c.facets.type?.[0]?.label,
      courseType: c.facets.type?.[0]?.value,
      when: [
        [c.facets.season?.[0]?.label, c.facets.year?.[0]?.label].filter(Boolean).join(' '),
        c.facets.place?.[0]?.label,
      ]
        .filter(Boolean)
        .join(listSeparator(locale)),
      fellows: (c.facets.fellow ?? []).map((f) => f.label),
      image: c.image ? { src: c.image, alt: c.imageAlt ?? '', ...c.imageFocalPoint } : undefined,
      deadline: c.deadline,
    }))
    // The nearest deadline first; those without one last.
    .sort((a, b) => (a.deadline ?? '9999').localeCompare(b.deadline ?? '9999'))

  return [...programmeItems, ...courseItems]
}

/**
 * The home page's writing: every featured article, newest first; while
 * fewer than `minCount` are featured, the newest of the rest fill the row.
 */
export const getHomeWriting = async (
  payload: Payload,
  locale: Locale,
  minCount = 3,
): Promise<Article[]> => {
  const query = async (where: Where, limit: number) =>
    (
      await payload.find({
        collection: 'articles',
        where: { and: [{ _status: { equals: 'published' } }, where] },
        sort: ['-published_date', '-createdAt'],
        depth: 2,
        limit,
        locale,
        fallbackLocale: otherLocale(locale),
        overrideAccess: false,
      })
    ).docs
  const featured = await query({ featured: { equals: true } }, 0)
  if (featured.length >= minCount) return featured
  return [
    ...featured,
    ...(await query({ featured: { not_equals: true } }, minCount - featured.length)),
  ]
}

export type HomeStats = { years: number; courses: number; fellows: number }

/** The institute in three numbers, all counted from the archive. */
export const getHomeStats = async (payload: Payload): Promise<HomeStats> => {
  const [courses, fellows] = await Promise.all([
    payload.count({
      collection: 'courses',
      where: { and: [{ _status: { equals: 'published' } }, { tier: { equals: 'public' } }] },
    }),
    payload.find({
      collection: 'courses',
      where: { _status: { equals: 'published' } },
      limit: 0,
      depth: 0,
      select: { fellows: true },
    }),
  ])
  const distinct = (ids: unknown[]) => new Set(ids.map((v) => relId(v))).size
  return {
    // CILAS opened in 2013.
    years: new Date().getFullYear() - 2013,
    courses: courses.totalDocs,
    fellows: distinct(fellows.docs.flatMap((c) => c.fellows ?? [])),
  }
}

export type PressOutlet = { name: string; href?: string; logo?: string }

/**
 * The outlets that have written about CILAS, most recent first, each linking
 * to its latest piece, with its logo when it has one.
 */
export const getPressOutlets = async (payload: Payload, locale: Locale): Promise<PressOutlet[]> => {
  const { docs } = await payload.find({
    collection: 'press',
    sort: '-published_date',
    limit: 0,
    depth: 1, // the outlet's logo
    locale,
    fallbackLocale: 'en',
  })
  const outlets = new Map<string, PressOutlet>()
  for (const piece of docs as Press[]) {
    const outlet = piece.outlet
    if (!outlet?.name || outlets.has(outlet.name)) continue
    const link = piece.links?.find((l) => l.url) ?? null
    const logo = obj<Media>(outlet.logo)
    outlets.set(outlet.name, {
      name: outlet.name,
      ...(link?.url ? { href: link.url } : {}),
      ...(logo?.url ? { logo: logo.url } : {}),
    })
  }
  return [...outlets.values()]
}
