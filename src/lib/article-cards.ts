import { mediaThumbnail } from '@/lib/media-image'
import type { getFormatter } from 'next-intl/server'

import { authorNames, excerptOf, joinNames, publicationOf, readingMinutes } from '@/lib/articles'
import { mediaImage, type MediaImage } from '@/lib/media-image'
import { numberingSystemOf } from '@/lib/digits'
import { scriptOf } from '@/lib/search-rows'
import { pathOf } from '@/lib/paths'
import type { Article, Media, Person } from '@/payload-types'

export type ArticleCard = {
  id: string
  /** Locale-prefixed (`/en/articles/x`): render it with `next/link` or `<a>`, never the `@/i18n/navigation` Link, which adds the prefix again. */
  href: string
  title: string
  excerpt: string
  category: string
  date: string
  dateLabel: string
  readTime: number
  readTimeLabel: string
  author: { name: string; avatar?: string }
  /** The cover, with its size when known so a frame can follow its shape. */
  image?: MediaImage & { width?: number; height?: number }
  featured?: boolean
  /** The script the title is written in: on the other language's page it gets a chip. */
  language?: 'ar' | 'en'
}

/**
 * An article's date as the index prints it: day, month and year, or the year
 * alone for an archive article, which the import dates on the first of January
 * at midnight because only its year is known.
 */
export const articleDateLabel = (
  iso: string,
  locale: string,
  format: Awaited<ReturnType<typeof getFormatter>>,
): string => {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const yearOnly =
    iso.slice(5, 10) === '01-01' && date.getUTCHours() === 0 && date.getUTCMinutes() === 0
  return format.dateTime(date, {
    ...(yearOnly ? {} : { day: 'numeric', month: 'short' }),
    year: 'numeric',
    timeZone: 'UTC',
    numberingSystem: numberingSystemOf(locale),
  })
}

/**
 * An article as an Arc blog-grid card, in the site language. Its category
 * is its publication, or `otherCategory` when it belongs to none.
 */
const media = (v: unknown): Media | undefined =>
  typeof v === 'object' && v !== null && (v as Media).url ? (v as Media) : undefined

const avatarOf = (p: Person | undefined): string | undefined => {
  const photo = media(p?.photo)
  return photo ? mediaThumbnail(photo) : undefined
}

const byline = (people: Person[], and: string) => {
  const avatar = avatarOf(people.find((p) => avatarOf(p)))
  return {
    name: joinNames(
      people.map((p) => p.name),
      and,
    ),
    ...(avatar ? { avatar } : {}),
  }
}

export const toArticleCard = (
  a: Article,
  {
    locale,
    format,
    minutesLabel,
    and,
    otherCategory,
  }: {
    locale: string
    format: Awaited<ReturnType<typeof getFormatter>>
    minutesLabel: (m: number) => string
    and: string
    otherCategory: string
  },
): ArticleCard => {
  const writer = (a.authors ?? []).find((p): p is Person => typeof p === 'object' && p !== null)
  // Only the article's own cover: a card without one shows the CILAS mark.
  const image = media(a.cover_image)
  const date = a.published_date ?? a.createdAt
  const minutes = readingMinutes(a)
  return {
    id: String(a.id),
    href: pathOf('articles', a, locale) ?? '#',
    title: a.title,
    excerpt: excerptOf(a, 160),
    category: publicationOf(a)?.title ?? otherCategory,
    date: date.slice(0, 10),
    dateLabel: format.dateTime(new Date(date), 'year'),
    readTime: minutes,
    // An article with no body has no reading time, not "0 min".
    readTimeLabel: minutes > 0 ? minutesLabel(minutes) : '',
    author: { ...byline(writer ? [writer] : [], and), name: joinNames(authorNames(a), and) },
    ...(image?.url
      ? {
          image: {
            ...mediaImage(image)!,
            ...(image.width && image.height ? { width: image.width, height: image.height } : {}),
          },
        }
      : {}),
    ...(a.featured ? { featured: true } : {}),
    language: scriptOf(a.title ?? ''),
  }
}
