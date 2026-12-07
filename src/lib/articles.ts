import { plainText } from '@/lib/plaintext'
import { isRelation as isObject, relId } from '@/lib/relation'

import type { Article, Person, Publication } from '@/payload-types'

export const authorNames = (article: Pick<Article, 'authors'>): string[] =>
  (article.authors ?? []).filter(isObject<Person>).map((p) => p.name)

export const joinNames = (names: string[], and = 'and'): string =>
  names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} ${and} ${names.at(-1)}`

/** The first publication the article belongs to (the join lists them). */
export const publicationOf = (article: Pick<Article, 'publications'>): Publication | undefined =>
  (article.publications?.docs ?? []).find(isObject<Publication>)

/** The opening of the body as plain text, cut at a word boundary. */
export const excerptOf = (article: Pick<Article, 'body'>, max = 220): string => {
  if (!article.body) return ''
  const firstParagraph = article.body.root.children.find((n) => n.type === 'paragraph')
  const text = plainText({
    data: { root: { ...article.body.root, children: firstParagraph ? [firstParagraph] : [] } },
  })
    .replace(/\s+/g, ' ')
    .trim()
  if (text.length <= max) return text
  return `${text.slice(0, text.lastIndexOf(' ', max))}…`
}

/**
 * Whether a description repeats the article's opening, so the reader would
 * read it twice: the page's lead is the description, and the body often
 * starts on the same words when the description was cut from the body.
 */
export const repeatsOpening = (description: string, body: Article['body']): boolean => {
  if (!body) return false
  const lead = description.replace(/\s+/g, ' ').trim()
  if (!lead) return false
  const text = plainText({ data: body }).replace(/\s+/g, ' ').trim()
  return text.startsWith(lead.endsWith('…') ? lead.slice(0, -1) : lead)
}

/** Minutes to read at about 220 words a minute. */
export const readingMinutes = (article: Pick<Article, 'body'>): number => {
  if (!article.body) return 0
  const words = plainText({ data: article.body }).split(/\s+/).filter(Boolean).length
  return Math.max(1, Math.round(words / 220))
}

export const yearOf = (article: Pick<Article, 'published_date' | 'createdAt'>): string =>
  new Date(article.published_date ?? article.createdAt).getFullYear().toString()

/** Twelve rows a page: the grid's rows of two, three and four close without a gap. */
export const ARTICLE_PAGE_SIZE = 12

/** How many featured articles the index's strip holds; fewer, and it does not show. */
export const FEATURED_STRIP_SIZE = 3

const categoryOf = (article: Article) => publicationOf(article)?.slug ?? 'other'

/**
 * What one tab of the article index lists, in its order. A publication keeps
 * its own order (its print edition's contents: the foreword, then the essays),
 * then any article it does not order, newest first. "All" lifts its first
 * three featured articles into the strip above the rows, and the rows leave
 * them out; with fewer than three there is no strip.
 */
export const articleListing = (articles: Article[], publication?: string) => {
  if (!publication) {
    const picked = articles.filter((a) => a.featured)
    const featured =
      picked.length >= FEATURED_STRIP_SIZE ? picked.slice(0, FEATURED_STRIP_SIZE) : []
    return {
      total: articles.length,
      featured,
      list: articles.filter((a) => !featured.includes(a)),
    }
  }
  const inTab = articles.filter((a) => categoryOf(a) === publication)
  const order = (publicationOf(inTab[0] ?? {})?.articles ?? []).map((v) => String(relId(v)))
  const rank = (a: Article) => {
    const i = order.indexOf(String(a.id))
    return i < 0 ? order.length : i
  }
  // A stable sort keeps the newest-first order among unordered articles.
  const list = [...inTab].sort((a, b) => rank(a) - rank(b))
  return { total: list.length, featured: [], list }
}

export const articleListSelection = (
  articles: Article[],
  query: { publication?: string; page?: string | number },
) => {
  const publication = articles.some((article) => categoryOf(article) === query.publication)
    ? query.publication
    : undefined
  const { list } = articleListing(articles, publication)
  const pages = Math.max(1, Math.ceil(list.length / ARTICLE_PAGE_SIZE))
  const requested = Number(query.page)
  const page = Number.isSafeInteger(requested) && requested > 0 ? Math.min(requested, pages) : 1
  return { page, publication }
}

/**
 * One page of the article index: its tab's featured strip (page 1 only), the
 * rows of the page, and the counts for the header and the pages below.
 */
export const articleListPage = (
  articles: Article[],
  query: { publication?: string; page?: string | number },
) => {
  const selection = articleListSelection(articles, query)
  const { total, featured, list } = articleListing(articles, selection.publication)
  const start = (selection.page - 1) * ARTICLE_PAGE_SIZE
  return {
    ...selection,
    total,
    pageCount: Math.max(1, Math.ceil(list.length / ARTICLE_PAGE_SIZE)),
    featured: selection.page === 1 ? featured : [],
    rows: list.slice(start, start + ARTICLE_PAGE_SIZE),
  }
}

export const articleListPath = (page: number, publication?: string): string => {
  const query = new URLSearchParams()
  if (publication) query.set('publication', publication)
  if (Number.isSafeInteger(page) && page > 1) query.set('page', String(page))
  return `/articles${query.size ? `?${query}` : ''}`
}
