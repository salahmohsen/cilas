import { type Locale, otherLocale } from '@/i18n/routing'
import { relId } from '@/lib/relation'
import { hasText } from '@payloadcms/richtext-lexical/shared'
import type { Payload, Where } from 'payload'

import type { Article, Media, Publication } from '@/payload-types'
import type { Reader } from '@/lib/reader'
import { previewWhere } from '@/lib/preview-access'

/**
 * Published articles a visitor may read, newest first. Access rules apply
 * (`overrideAccess: false`), so tiers are honoured and drafts — imported
 * articles awaiting review among them — stay off the list. A field missing in
 * the site language falls back to the other language (CONTEXT.md, content
 * language).
 */
export const getPublishedArticles = async (
  payload: Payload,
  locale: Locale = 'en',
  user: Reader = null,
) =>
  payload.find({
    collection: 'articles',
    where: { _status: { equals: 'published' } },
    sort: ['-published_date', '-createdAt'],
    depth: 2,
    limit: 200,
    locale,
    fallbackLocale: otherLocale(locale),
    overrideAccess: false,
    user,
  })

/** The publications listing an article, shaped as its `publications` join. */
const publicationsOf = async (
  payload: Payload,
  id: number,
  locale: Locale,
  user: Reader,
): Promise<Article['publications']> => {
  const { docs } = await payload.find({
    collection: 'publications',
    where: { articles: { equals: id } },
    depth: 1,
    pagination: false,
    locale,
    overrideAccess: false,
    user,
  })
  return { docs, hasNextPage: false, totalDocs: docs.length }
}

/**
 * A Publication's SEO fields, its image loaded: the join on an article carries
 * that image only as an id.
 */
export const getPublicationSeo = async (
  payload: Payload,
  slug: string,
  locale: Locale,
  user: Reader = null,
) => {
  const { docs } = await payload.find({
    collection: 'publications',
    where: { slug: { equals: slug } },
    select: { meta: true },
    depth: 1,
    limit: 1,
    locale,
    fallbackLocale: otherLocale(locale),
    overrideAccess: false,
    user,
  })
  return docs[0]
}

/**
 * Whether a body has content. An editor that was cleared in the admin saves a
 * root with one empty paragraph, not null, so Payload's own fallback skips it
 * and a length check would take it for text.
 */
export const hasBody = (a?: Pick<Article, 'body'> | null): boolean => hasText(a?.body)

export type ArticleReading = {
  /** The article with its metadata in the site language. */
  article: Article
  /** The language the body below is written in. */
  contentLocale: Locale
  body: Article['body']
  title: string
  /** Whether the body also exists in the other language. */
  hasOther: boolean
  /** The same article read in the other language (names missing here are there). */
  other?: Article
  /** Whether this is the latest draft: draft mode, and the reader may edit the article. */
  draft: boolean
}

/**
 * One article as a visitor reads it. The page stays in the site language;
 * when the article has no text in it, its body (and title) come from its
 * content language. In preview (draft mode) an article the reader may edit is
 * read as its latest draft; any other article reads as published, because the
 * draft-mode cookie outlives the preview that set it. Access rules also apply,
 * so a `community` article opens only for a signed-in reader.
 */
export const getArticleForReading = async (
  payload: Payload,
  slug: string,
  { locale, preview = false, user = null }: { locale: Locale; preview?: boolean; user?: Reader },
): Promise<ArticleReading | undefined> => {
  const scope = preview ? await previewWhere(payload, 'articles', user) : false
  const read = (l: Locale, draft: boolean) =>
    payload
      .find({
        collection: 'articles',
        where: draft
          ? { and: [{ slug: { equals: slug } }, scope || {}] }
          : { and: [{ slug: { equals: slug } }, { _status: { equals: 'published' } }] },
        limit: 1,
        depth: 2,
        locale: l,
        fallbackLocale: false,
        draft,
        // The Local API skips access rules unless told otherwise.
        overrideAccess: false,
        // A draft read gets no joins (security audit 2026-10-29); a published
        // read keeps them, so the page knows the article's collection.
        ...(draft ? { joins: false as const } : {}),
        user,
      })
      .then((r) => r.docs[0])

  const editable = scope === false ? undefined : await read(locale, true)
  const draft = editable !== undefined
  const article = editable ?? (await read(locale, false))
  if (!article) return undefined
  // A draft read gets no joins, so it looks the article's publications up under
  // the same access rules: the page still finds its collection.
  if (draft) article.publications = await publicationsOf(payload, article.id, locale, user)
  const other = otherLocale(locale)
  const inOther = await read(other, draft)

  if (hasBody(article)) {
    return {
      article,
      contentLocale: locale,
      body: article.body,
      title: article.title,
      hasOther: hasBody(inOther),
      other: inOther,
      draft,
    }
  }
  if (inOther && hasBody(inOther)) {
    return {
      article,
      contentLocale: other,
      body: inOther.body,
      title: article.title || inOther.title,
      hasOther: false,
      other: inOther,
      draft,
    }
  }
  return {
    article,
    contentLocale: locale,
    body: null,
    title: article.title || inOther?.title || '',
    hasOther: false,
    other: inOther,
    draft,
  }
}

/**
 * Related articles (CONTEXT.md): those an editor picked, then others from the
 * same publication, then ones sharing a tag, then others by the same author —
 * at most `limit`, and only ones this visitor may read.
 */
export const getRelatedArticles = async (
  payload: Payload,
  article: Article,
  locale: Locale,
  limit = 3,
  user: Reader = null,
): Promise<Article[]> => {
  const picked: Article[] = []
  const seen = new Set<number>([article.id])

  const take = async (where: Where | null, order?: number[]) => {
    if (!where || picked.length >= limit) return
    const { docs } = await payload.find({
      collection: 'articles',
      where: { and: [where, { _status: { equals: 'published' } }, { id: { not_in: [...seen] } }] },
      depth: 1,
      limit: limit * 3,
      locale,
      fallbackLocale: otherLocale(locale),
      overrideAccess: false,
      user,
    })
    const ordered = order
      ? order.map((id) => docs.find((d) => d.id === id)).filter((d): d is Article => Boolean(d))
      : docs
    for (const doc of ordered) {
      if (picked.length >= limit || seen.has(doc.id)) continue
      seen.add(doc.id)
      picked.push(doc)
    }
  }

  const editorIds = (article.related_articles ?? []).map((v) => relId(v))
  await take(editorIds.length ? { id: { in: editorIds } } : null, editorIds)

  const publication = (article.publications?.docs ?? []).find(
    (p) => typeof p === 'object' && p !== null,
  )
  const siblingIds =
    publication && typeof publication === 'object'
      ? (publication.articles ?? []).map((v) => relId(v))
      : []
  await take(siblingIds.length ? { id: { in: siblingIds } } : null, siblingIds)

  const tags = (article.tags ?? []).map((t) => t.tag).filter((t): t is string => Boolean(t))
  await take(tags.length ? { 'tags.tag': { in: tags } } : null)

  const authorIds = (article.authors ?? []).map((v) => relId(v))
  await take(authorIds.length ? { authors: { in: authorIds } } : null)

  return picked
}

export type ArticleCollection = {
  publication: Publication
  /** Every article of the publication, in its order. */
  articles: Article[]
}

/**
 * The publication an article belongs to, with all its articles in the order
 * the publication gives them (its print edition's contents), or undefined
 * when the article belongs to none. Only articles this visitor may read.
 */
export const getArticleCollection = async (
  payload: Payload,
  article: Article,
  locale: Locale,
  user: Reader = null,
): Promise<ArticleCollection | undefined> => {
  const publication = (article.publications?.docs ?? []).find(
    (p): p is Publication => typeof p === 'object' && p !== null,
  )
  if (!publication) return undefined
  const order = (publication.articles ?? []).map((v) => relId(v))
  if (order.length < 2) return undefined
  const { docs } = await payload.find({
    collection: 'articles',
    where: { and: [{ id: { in: order } }, { _status: { equals: 'published' } }] },
    // Two levels: a card's picture may be its writer's photo.
    depth: 2,
    pagination: false,
    locale,
    fallbackLocale: otherLocale(locale),
    overrideAccess: false,
    user,
  })
  const articles = order
    .map((id) => docs.find((d) => d.id === id))
    .filter((d): d is Article => Boolean(d))
  return { publication, articles }
}

/**
 * Publication covers by publication id. An article card falls back to its
 * publication's cover; the join that links them is not populated deep enough
 * to carry the image, so the covers are looked up once per page.
 */
export const getPublicationCovers = async (payload: Payload): Promise<Map<number, Media>> => {
  const { docs } = await payload.find({
    collection: 'publications',
    depth: 1,
    limit: 50,
    overrideAccess: false,
  })
  const covers = new Map<number, Media>()
  for (const p of docs)
    if (typeof p.cover_image === 'object' && p.cover_image?.url) covers.set(p.id, p.cover_image)
  return covers
}
