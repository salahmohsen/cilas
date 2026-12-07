import { CoverImage } from '@/components/cover-image'
import { isRtl, type Locale } from '@/i18n/routing'
import { detailPath, pathOf } from '@/lib/paths'
import { currentReader } from '@/lib/reader'
import { isRelation as isObject } from '@/lib/relation'
import config from '@payload-config'
import { VisualEditing } from '@payload-inline-visual-editor/react'
import { ArrowLeft, ArrowRight, ArrowUpRight, Languages } from 'lucide-react'
import Image from 'next/image'
import { getFormatter, getTranslations } from 'next-intl/server'
import { draftMode } from 'next/headers'
import NextLink from 'next/link'
import { notFound } from 'next/navigation'
import { getPayload } from 'payload'
import React from 'react'

import { getArticleCollection, getArticleForReading, getRelatedArticles } from '@/api/articles.api'
import type { Reader } from '@/lib/reader'
import { resolveCardStacks } from '@/api/card-stacks.api'
import { getContactEmail } from '@/api/contact.api'
import { AdminFrameOnly } from '@/components/admin-frame-only'
import { AIInstructions } from '@/components/ai-instructions'
import { ArticleCardGrid } from '@/components/article/article-card-grid'
import { ArticleCardStack } from '@/components/article/article-card-stack'
import {
  ArticleCollectionRail,
  type CollectionEntry,
} from '@/components/article/article-collection-rail'
import { ArticleContributors, type Credit } from '@/components/article/article-contributors'
import {
  ArticleNotes,
  ArticleToc,
  ReadingProgress,
  TextSize,
} from '@/components/article/reading-tools'
import { CourseRail } from '@/components/course/course-rail'
import { EditorFields, labelOf } from '@/components/editor-fields'
import { PersonLink, photoOf } from '@/components/person/contributors'
import { PubChevron } from '@/components/pub-chevron'
import { RefreshRouteOnSave } from '@/components/RefreshRouteOnSave'
import { ResolvedRichTextField as RichTextField } from '@/components/resolved-rich-text-field'
import { RisoTile, WRITING_FIGURES, WRITING_INKS } from '@/components/riso-tile'
import { Schema } from '@/components/schema'
import { NewsletterForm } from '@/components/newsletter-form'
import { ShareBar } from '@/components/share-bar'
import { StudyWithAI } from '@/components/study-with-ai'
import { env } from '@/env'
import { courseTypeKey } from '@/fields/course-type'
import { Link } from '@/i18n/navigation'
import { splitBody } from '@/lib/article-body'
import { toArticleCard } from '@/lib/article-cards'
import { excerptOf, publicationOf, readingMinutes, repeatsOpening, yearOf } from '@/lib/articles'
import { localDigits } from '@/lib/digits'
import { newsletterList } from '@/lib/newsletter-list'
import { siteAiButtons } from '@/lib/ai-buttons'
import { editableIn } from '@/lib/editable'
import { ArticleFootnotes } from '@/components/article/article-footnotes'
import { footnotesOf } from '@/lib/footnotes'
import { focalPointStyle } from '@/lib/media-image'
import { absoluteUrl, articleSchema, breadcrumbSchema } from '@/lib/schema'
import type { Article, Media, Person } from '@/payload-types'

/** Which article, and who reads it (null: an anonymous visitor). */
type View = { locale: string; slug: string; user: Reader }

/** How many related articles the end of the page shows: one row. */
const RELATED_SHOWN = 3

/** The cover's width: the two-thirds column from 1024px (772px in the 1280px frame), the padded column below it. */
const COVER_SIZES =
  '(min-width: 80rem) 48.25rem, (min-width: 64rem) calc(66.67vw - 5rem), (min-width: 48rem) calc(100vw - 6rem), calc(100vw - 3rem)'

/**
 * One article, in laravel.com's post anatomy and the course page's classes: a
 * header band (breadcrumb, title, lead and every fact, once), then the text in
 * two thirds beside a dashed rail with its collection, "On this page", its
 * people, text size, sharing and AI; then one row of related articles.
 *
 * The cached page renders it for anonymous visitors; the signed-in page
 * (src/proxy.ts sends signed-in readers there) passes the account, so
 * `community` articles open too.
 */
export async function ArticlePage({ locale: siteLocale, slug, user: reader }: View) {
  const locale = siteLocale as Locale
  const { isEnabled: draftCookie } = await draftMode()
  const user = draftCookie ? await currentReader() : reader
  const payload = await getPayload({ config })

  const reading = await getArticleForReading(payload, slug, { locale, preview: draftCookie, user })
  if (!reading) notFound()
  const { article, contentLocale, body, title, subtitle, other, draft: preview } = reading
  // In the admin's live preview, mark the fields for the visual editor.
  const pe = editableIn(preview)

  // The institute's email, the share bar's mail recipient.
  const email = await getContactEmail()
  const [
    t,
    tl,
    tArticles,
    tShare,
    tFallback,
    format,
    collection,
    related,
    tf,
    tm,
    showAi,
    list,
    tFooter,
  ] = await Promise.all([
    getTranslations('Article'),
    getTranslations('Language'),
    getTranslations('Articles'),
    getTranslations('Share'),
    getTranslations('Fallback'),
    getFormatter(),
    getArticleCollection(payload, article, locale, user),
    // Editor picks, then the collection in its order, then shared tags and writers.
    getRelatedArticles(payload, article, locale, RELATED_SHOWN, user),
    getTranslations('Study.filters'),
    getTranslations('Meta'),
    siteAiButtons(payload),
    // The rail's signup shows only when there is a list to join, as the footer's does.
    newsletterList(payload),
    getTranslations('Footer'),
  ])
  const card = (a: Article) =>
    toArticleCard(a, {
      locale,
      format,
      minutesLabel: (m) => t('minutes', { count: m }),
      and: t('and'),
      otherCategory: tArticles('notes'),
    })
  const { text, notes, noteCount, sections, sectionTag } = splitBody(body)
  // The Card stack blocks in the text, loaded before it is drawn.
  const stacks = await resolveCardStacks(payload, text, {
    locale,
    user,
    current: article.id,
    articleItem: (a, i, total) => {
      const c = card(a)
      return {
        name: c.title,
        role: c.author.name,
        description: c.excerpt,
        href: pathOf('articles', a) ?? '#',
        ...(c.image
          ? {
              image: c.image.src,
              imageAlt: c.image.alt,
              imageFocalPoint: { focalX: c.image.focalX, focalY: c.image.focalY },
            }
          : {}),
        stat: t('essayOf', { n: i + 1, total }),
      }
    },
    articleCard: card,
    labels: {
      collection: (title) => t('collectionStack', { title }),
      articles: t('stackArticles'),
      courses: t('stackCourses'),
      courseType: (type) => tf(courseTypeKey(type)),
    },
  })
  const footnotes = footnotesOf(text)
  const fallback = contentLocale !== locale
  const contentDir = isRtl(contentLocale) ? 'rtl' : 'ltr'
  const pub = publicationOf(article)
  const minutes = readingMinutes({ body })
  const original = article.translation
  const hasOriginal = Boolean(original?.original_title || original?.original_source)
  // "English" / "الإنجليزية": the original's language, named in the site language.
  const originalLanguage =
    original?.original_language && original.original_language !== 'other'
      ? new Intl.DisplayNames([locale], { type: 'language' }).of(original.original_language)
      : undefined

  // People, named in the site language; a name missing there comes from the
  // article's other-language copy.
  const otherPeople = new Map<number, Person>()
  for (const p of [
    ...(other?.authors ?? []),
    ...(other?.credits ?? []).flatMap((c) => c.people),
    ...(other?.translation?.original_authors ?? []),
  ])
    if (isObject<Person>(p)) otherPeople.set(p.id, p)
  const named = (p: Person): Person =>
    p.name ? p : { ...p, name: otherPeople.get(p.id)?.name ?? p.slug }
  const peopleOf = (xs: Array<number | Person> | null | undefined) =>
    (xs ?? []).filter(isObject<Person>).map(named)
  const writers = peopleOf(article.authors)
  const originalAuthors = peopleOf(original?.original_authors)
  // The rail's people: writers, then translators and every other credit.
  const credits: Credit[] = []
  const add = (person: Person, role: string) => {
    if (credits.some((c) => c.id === person.id && c.role === role)) return
    const photo = photoOf(person)
    credits.push({
      id: person.id,
      name: person.name,
      href: detailPath('people', String(person.slug)),
      role,
      ...(photo
        ? {
            photo: {
              src: photo,
              style: focalPointStyle(typeof person.photo === 'object' ? person.photo : undefined),
            },
          }
        : {}),
    })
  }
  for (const w of writers) add(w, t('roles.author'))
  for (const c of article.credits ?? [])
    for (const p of peopleOf(c.people)) add(p, c.label || t(`roles.${c.role}`))
  const cover = isObject<Media>(article.cover_image) ? article.cover_image : undefined
  // What a search engine reads (JSON-LD): the same facts the page shows —
  // the cover, the SEO description or the opening's excerpt, the writers.
  const metaImage = isObject<Media>(article.meta?.image) ? article.meta.image : cover
  const schema = articleSchema({
    article,
    locale,
    inLanguage: contentLocale,
    title,
    description: article.meta?.description || excerptOf({ subtitle, body }, 160),
    image: metaImage?.url ? absoluteUrl(metaImage.url) : null,
    authors: writers,
    publisherName: tm('siteName'),
  })
  // Where the article sits on the site: home, the collection, the article.
  const crumbs = breadcrumbSchema([
    { name: tm('siteName'), path: '/' },
    { name: tArticles('title'), path: `/${locale}/articles` },
    { name: title, path: pathOf('articles', article, locale) },
  ])
  // The header's lead: the subtitle, else the article's description when it
  // has one, in its words and not the body's opening said twice.
  const lead = subtitle
    ? { text: subtitle, path: 'subtitle' }
    : article.meta?.description && !repeatsOpening(article.meta.description, body)
      ? { text: article.meta.description, path: 'meta.description' }
      : null

  const year = article.published_date
    ? format.dateTime(new Date(article.published_date), 'year')
    : localDigits(yearOf(article), locale)
  const hasContents = sections.length >= 3

  const articlePath = pathOf('articles', article, locale) ?? ''
  const printEdition = pub?.print_edition_url
    ? { href: pub.print_edition_url, label: t('printEdition'), kind: 'print' as const }
    : undefined

  // Its collection: where it sits, its neighbours, and every article as the rail lists it.
  const place = collection ? collection.articles.findIndex((a) => a.id === article.id) : -1
  const collectionHref = collection ? `/articles?publication=${collection.publication.slug}` : ''
  const part = collection ? t('partOf', { n: place + 1, total: collection.articles.length }) : null
  const previous = collection && place > 0 ? collection.articles[place - 1] : undefined
  const next = collection && place >= 0 ? collection.articles[place + 1] : undefined
  const entries: CollectionEntry[] = (collection?.articles ?? []).map((a, i) => ({
    id: a.id,
    index: localDigits(String(i + 1).padStart(2, '0'), locale),
    title: a.title,
    href: pathOf('articles', a) ?? '#',
  }))
  const collectionRail = collection ? (
    <ArticleCollectionRail
      current={article.id}
      entries={entries}
      heading={t('inCollection')}
      href={collectionHref}
      labels={{
        showAll: t('showAllCollection', { count: entries.length }),
        showFewer: t('showFewer'),
      }}
      part={part!}
      title={collection.publication.title}
    />
  ) : null

  // Every fact, once, in the header: when, where, how long, by whom, which part.
  const writerFact = writers.length ? (
    <PeopleLinks and={t('and')} people={writers} />
  ) : credits[0] ? (
    <Link href={credits[0].href}>{credits[0].name}</Link>
  ) : null
  const facts: Array<{ key: string; label: string; value: React.ReactNode; path?: string }> = [
    {
      key: 'published',
      label: t('published'),
      path: 'published_date',
      value: <time dateTime={article.published_date ?? article.createdAt}>{year}</time>,
    },
    ...(pub
      ? [
          {
            key: 'publication',
            label: t('publication'),
            value: (
              <Link href={`/articles?publication=${pub.slug}`}>
                <bdi>{pub.title}</bdi>
              </Link>
            ),
          },
        ]
      : []),
    ...(minutes > 0
      ? [{ key: 'minutes', label: t('readingTime'), value: t('minutes', { count: minutes }) }]
      : []),
    ...(writerFact
      ? [
          {
            key: 'author',
            label: writers.length ? t('roles.author') : credits[0]!.role,
            path: 'authors',
            value: writerFact,
          },
        ]
      : []),
    ...(part ? [{ key: 'collection', label: t('collection'), value: part }] : []),
  ]

  // The rail and the phone's block both draw it, each with its own heading id.
  const people = (id: string) => (
    <section aria-labelledby={id} {...pe('authors')}>
      <h2 className="pub-course-rail-heading" id={id}>
        {t('people')}
      </h2>
      <ArticleContributors credits={credits} />
    </section>
  )
  const share = (
    <ShareBar
      email={email}
      file={printEdition}
      label={tShare('article')}
      path={articlePath}
      title={title}
    />
  )
  const ai = <StudyWithAI kind="article" path={articlePath} />
  const newsletter = (id: string) => (
    <section aria-labelledby={id}>
      <h2 className="pub-course-rail-heading" id={id}>
        {tFooter('newsletterTitle')}
      </h2>
      <p className="pub-rail-note">{tFooter('newsletterText')}</p>
      <NewsletterForm source="article" variant="rail" />
    </section>
  )

  // The related row: its collection's name when every card comes from it.
  const relatedHeading =
    collection && related.every((r) => collection.articles.some((a) => a.id === r.id))
      ? t('moreFrom', { title: collection.publication.title })
      : t('related')
  // "See all 7 articles" when the collection has more than the row shows; else every article.
  const seeAll =
    collection && collection.articles.length - 1 > related.length
      ? { href: collectionHref, label: t('seeAllArticles', { count: collection.articles.length }) }
      : { href: '/articles', label: tArticles('allArticles') }
  let tiles = 0
  const relatedCards = related.map((a) => {
    const c = card(a)
    return { c, ink: c.image ? undefined : WRITING_INKS[tiles++ % WRITING_INKS.length] }
  })

  // Previous and next in the collection: the column's last row, edge to edge, flush with its foot.
  const pager =
    previous || next ? (
      <nav aria-label={t('inCollection')} className="pub-article-pager">
        {previous ? (
          <Link className="group" href={pathOf('articles', previous) ?? '#'}>
            <span className="pub-article-pager-label">
              <ArrowLeft aria-hidden className="rtl:-scale-x-100" size={14} />
              {t('previousInCollection')}
            </span>
            <span className="pub-article-pager-title group-hover:underline">
              <bdi>{previous.title}</bdi>
            </span>
          </Link>
        ) : null}
        {next ? (
          <Link className="group" data-next href={pathOf('articles', next) ?? '#'}>
            <span className="pub-article-pager-label">
              {t('nextInCollection')}
              <ArrowRight aria-hidden className="rtl:-scale-x-100" size={14} />
            </span>
            <span className="pub-article-pager-title group-hover:underline">
              <bdi>{next.title}</bdi>
            </span>
          </Link>
        ) : null}
      </nav>
    ) : null

  return (
    <div className="pub-article">
      {preview && (
        <AdminFrameOnly>
          <RefreshRouteOnSave />
          <VisualEditing draft serverURL={env.NEXT_PUBLIC_SERVER_URL} />
        </AdminFrameOnly>
      )}
      <ReadingProgress target="article-text" />
      {/* The article itself, as data a search engine reads. */}
      <Schema data={[schema, crumbs]} />
      <article
        aria-labelledby="article-title"
        {...pe.scope({ collection: 'articles', id: article.id })}
      >
        {preview ? (
          <AdminFrameOnly>
            <div className="pub-course-pad pt-8">
              <EditorFields
                pe={pe}
                fields={[
                  { label: 'Visibility', path: 'tier', value: article.tier },
                  { label: 'Slug', path: 'slug', value: article.slug },
                  { label: 'Featured', path: 'featured', value: article.featured ? 'Yes' : 'No' },
                  {
                    label: 'Tags',
                    path: 'tags',
                    value: article.tags?.map((x) => x.tag).join(', '),
                  },
                  {
                    label: 'Related articles',
                    path: 'related_articles',
                    value: article.related_articles?.map(labelOf).join(', '),
                  },
                  {
                    label: 'Original language',
                    path: 'translation.original_language',
                    value: article.translation?.original_language,
                  },
                  {
                    label: 'Original title',
                    path: 'translation.original_title',
                    value: article.translation?.original_title,
                  },
                  {
                    label: 'Original authors',
                    path: 'translation.original_authors',
                    value: article.translation?.original_authors?.map(labelOf).join(', '),
                  },
                  {
                    label: 'Original source',
                    path: 'translation.original_source',
                    value: article.translation?.original_source,
                  },
                  { label: 'SEO title', path: 'meta.title', value: article.meta?.title },
                  {
                    label: 'SEO description',
                    path: 'meta.description',
                    value: article.meta?.description,
                  },
                  { label: 'SEO image', path: 'meta.image', value: labelOf(article.meta?.image) },
                ]}
              />
            </div>
          </AdminFrameOnly>
        ) : null}

        <header className="pub-course-band pub-course-pad">
          <nav aria-label={t('breadcrumb')}>
            <ol className="pub-course-crumbs" role="list">
              {pub ? (
                <>
                  <li>
                    <Link href="/articles">{tArticles('title')}</Link>
                  </li>
                  <li aria-hidden>/</li>
                  <li>
                    <Link className="text-pub-ink" href={`/articles?publication=${pub.slug}`}>
                      <bdi>{pub.title}</bdi>
                    </Link>
                  </li>
                </>
              ) : (
                <li>
                  <Link className="inline-flex items-center gap-1.5" href="/articles">
                    <ArrowLeft aria-hidden className="rtl:-scale-x-100" size={14} />
                    {tArticles('title')}
                  </Link>
                </li>
              )}
            </ol>
          </nav>
          <h1
            className="pub-course-title article-title"
            dir={contentDir}
            id="article-title"
            lang={contentLocale}
            {...pe('title')}
          >
            {title}
          </h1>
          {lead ? (
            <p className="pub-course-lead" dir="auto" lang={contentLocale} {...pe(lead.path)}>
              {lead.text}
            </p>
          ) : null}
          <div className="pub-article-actions">
            <dl className="pub-course-facts">
              {facts.map(({ key, label, value, path }) => (
                <div key={key} {...(path ? pe(path) : {})}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </header>

        <div className="pub-course-split">
          <div className="pub-course-main pub-course-pad">
            {cover?.url ? (
              <CoverImage
                preload
                sizes={COVER_SIZES}
                alt={cover.alt ?? ''}
                className="pub-course-cover"
                width={cover.width || 800}
                height={cover.height || 600}
                focal={cover}
                src={cover.url}
                {...pe('cover_image')}
              />
            ) : null}
            <div className="pub-article-measure pub-course-measure">
              {/* No text in the site language: show the content language, and say so. */}
              {fallback ? (
                <p className="pub-course-note" role="note">
                  {tFallback('onlyIn', { language: tl(contentLocale) })}
                </p>
              ) : null}

              <div
                className="pub-article-text grid grid-cols-1 gap-5"
                dir={contentDir}
                id="article-text"
                lang={contentLocale}
              >
                {text ? (
                  <div {...pe('body')}>
                    <RichTextField
                      user={user}
                      blocks={{
                        cardStack: (fields: { id?: string }) => {
                          const stack = fields.id ? stacks[fields.id] : undefined
                          if (!stack) return null
                          return stack.layout === 'grid' ? (
                            <ArticleCardGrid
                              categories={stack.categories}
                              label={stack.label}
                              posts={stack.posts}
                              seasons={stack.seasons}
                            />
                          ) : (
                            <ArticleCardStack
                              dir={isRtl(locale) ? 'rtl' : 'ltr'}
                              items={stack.items}
                              label={stack.label}
                              locale={locale}
                            />
                          )
                        },
                      }}
                      className="article-prose pub-article-prose"
                      data={text}
                      footnoteLabel={t('footnote')}
                      footnoteLocale={contentLocale}
                      footnotes={footnotes}
                    />
                  </div>
                ) : (
                  <p className="opacity-60">—</p>
                )}
                <ArticleFootnotes
                  backLabel={t('backToText')}
                  footnotes={footnotes}
                  locale={contentLocale}
                  renderNote={(f) => (
                    <RichTextField
                      user={user}
                      className="article-prose article-prose--notes"
                      data={f.note}
                    />
                  )}
                  title={t('footnotes')}
                />
                {notes && (
                  <div className="mt-6">
                    <ArticleNotes title={t('notes', { count: noteCount })}>
                      <RichTextField
                        user={user}
                        className="article-prose article-prose--notes"
                        data={notes}
                      />
                    </ArticleNotes>
                  </div>
                )}
              </div>

              {/* The original this text translates, with a way to read it. */}
              {hasOriginal && original && (
                <OriginalCard
                  authors={<PeopleLinks and={t('and')} people={originalAuthors} />}
                  hasAuthors={originalAuthors.length > 0}
                  labels={{
                    from: originalLanguage
                      ? t('translatedFrom', { language: originalLanguage })
                      : t('translation'),
                    read: t('readOriginal'),
                  }}
                  language={
                    original.original_language && original.original_language !== 'other'
                      ? original.original_language
                      : undefined
                  }
                  source={original.original_source}
                  title={original.original_title}
                  url={original.original_url}
                />
              )}

              {/* Phones and tablets: the rail's blocks, after the text. */}
              {collectionRail ? (
                <div className="pub-course-aside-block lg:hidden">{collectionRail}</div>
              ) : null}
              {credits.length ? (
                <div className="pub-course-aside-block lg:hidden">{people('article-people')}</div>
              ) : null}
              <section aria-labelledby="article-size" className="pub-course-aside-block lg:hidden">
                <h2 className="pub-course-rail-heading" id="article-size">
                  {t('textSize')}
                </h2>
                <TextSize target="article-text" />
              </section>
              <section aria-labelledby="article-share" className="pub-course-aside-block lg:hidden">
                <h2 className="pub-course-rail-heading" id="article-share">
                  {tShare('article')}
                </h2>
                <div className="pub-course-share">{share}</div>
              </section>
              {showAi ? (
                <section aria-labelledby="article-ai" className="pub-course-aside-block lg:hidden">
                  <h2 className="pub-course-rail-heading flex items-center gap-1.5" id="article-ai">
                    {tShare('aiHeading')}
                    <AIInstructions />
                  </h2>
                  <div className="pub-course-ai">{ai}</div>
                </section>
              ) : null}
              {list ? (
                <div className="pub-course-aside-block lg:hidden">
                  {newsletter('article-newsletter')}
                </div>
              ) : null}
            </div>
            {pager}
          </div>

          <aside aria-label={t('aboutText')} className="pub-course-rail max-lg:hidden">
            <CourseRail>
              {collectionRail}
              {hasContents ? (
                <ArticleToc
                  container="article-text"
                  heading={t('onThisPage')}
                  sectionTag={sectionTag}
                  sections={sections}
                />
              ) : null}
              {credits.length ? people('article-people-wide') : null}
              <section aria-labelledby="article-size-wide">
                <h2 className="pub-course-rail-heading" id="article-size-wide">
                  {t('textSize')}
                </h2>
                <TextSize target="article-text" />
              </section>
              <section aria-labelledby="article-share-wide">
                <h2 className="pub-course-rail-heading" id="article-share-wide">
                  {tShare('article')}
                </h2>
                <div className="pub-course-share">{share}</div>
              </section>
              {showAi ? (
                <section aria-labelledby="article-ai-wide">
                  <h2
                    className="pub-course-rail-heading flex items-center gap-1.5"
                    id="article-ai-wide"
                  >
                    {tShare('aiHeading')}
                    <AIInstructions />
                  </h2>
                  <div className="pub-course-ai">{ai}</div>
                </section>
              ) : null}
              {list ? newsletter('article-newsletter-wide') : null}
            </CourseRail>
          </aside>
        </div>
      </article>

      {relatedCards.length ? (
        <section aria-labelledby="article-related" className="pub-course-related">
          <div className="pub-course-related-head pub-course-pad">
            <h2 className="pub-course-h2" id="article-related">
              {relatedHeading}
            </h2>
            <Link
              className="group inline-flex items-center gap-1 text-(length:--pub-text-sm)/5 font-medium text-pub-ink"
              href={seeAll.href}
            >
              <span className="hover-underline">{seeAll.label}</span>
              <PubChevron className="text-pub-secondary" />
            </Link>
          </div>
          <div className="overflow-hidden border-t border-pub-rule">
            <ul className="pub-course-cards" role="list">
              {relatedCards.map(({ c, ink }) => (
                <li className="pub-course-card" key={c.id}>
                  {/* `c.href` carries the locale, so `next/link`: the i18n Link would add it twice. */}
                  <NextLink
                    className="group flex h-full flex-col focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-pub-ink"
                    href={c.href}
                  >
                    <span aria-hidden className="pub-course-card-media">
                      {ink ? (
                        <RisoTile
                          figure={WRITING_FIGURES[ink]}
                          foot={c.dateLabel}
                          ink={ink}
                          label={c.category}
                        />
                      ) : c.image ? (
                        <Image
                          alt=""
                          className="object-cover"
                          fill
                          sizes="(min-width: 80rem) 426px, (min-width: 48rem) 33vw, 100vw"
                          src={c.image.src}
                          style={focalPointStyle(c.image)}
                        />
                      ) : null}
                    </span>
                    <span className="pub-course-card-body">
                      <span className="font-mono text-(length:--pub-text-xs)/5 text-pub-muted">
                        <bdi>{c.category}</bdi> ·{' '}
                        <span className="tabular-nums">{c.dateLabel}</span>
                      </span>
                      <span className="pub-course-card-title group-hover:underline">
                        <bdi>{c.title}</bdi>
                      </span>
                      {c.excerpt ? (
                        <span className="line-clamp-2 text-(length:--pub-text-sm)/5 text-pub-muted">
                          <bdi>{c.excerpt}</bdi>
                        </span>
                      ) : null}
                      {c.author.name || c.readTime ? (
                        <span className="text-(length:--pub-text-xs)/5 text-pub-muted">
                          {c.author.name ? <bdi>{c.author.name}</bdi> : null}
                          {c.author.name && c.readTime ? ' · ' : null}
                          {c.readTime ? (
                            <span className="whitespace-nowrap tabular-nums">
                              {c.readTimeLabel}
                            </span>
                          ) : null}
                        </span>
                      ) : null}
                      <span className="mt-auto inline-flex items-center gap-1 pt-4 text-(length:--pub-text-sm)/5 font-medium text-pub-ink">
                        <span className="hover-underline">{t('readArticle')}</span>
                        <PubChevron className="text-pub-secondary" />
                      </span>
                    </span>
                  </NextLink>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}
    </div>
  )
}

/** Names, each linking to its person's page: "A", "A and B", "A, B and C". */
function PeopleLinks({ people, and }: { people: Person[]; and: string }) {
  return (
    <>
      {people.map((p, i) => (
        <span key={p.id}>
          {i > 0 && (i === people.length - 1 ? ` ${and} ` : ', ')}
          <PersonLink person={p} />
        </span>
      ))}
    </>
  )
}

/**
 * "Translated from English": the original's title in its own language and
 * direction (linked when we know where it lives), its authors (to their
 * pages), its source, and a button to read it. A hairline box, its label in
 * mono, its title in the editorial face.
 */
function OriginalCard({
  title,
  authors,
  hasAuthors,
  source,
  url,
  language,
  labels,
}: {
  title?: string | null
  authors: React.ReactNode
  hasAuthors: boolean
  source?: string | null
  url?: string | null
  language?: string
  labels: { from: string; read: string }
}) {
  const external = { rel: 'noopener', target: '_blank' } as const
  return (
    <aside className="pub-article-original">
      <p className="flex items-center gap-2 font-mono text-(length:--pub-text-xs)/5 text-pub-muted">
        <Languages aria-hidden size={14} />
        {labels.from}
      </p>
      {title && (
        // Its own direction for the words, the card's edge for alignment.
        <p className="pub-article-original-title rtl:text-right" dir="auto" lang={language}>
          {url ? (
            <a href={url} {...external}>
              {title}
            </a>
          ) : (
            title
          )}
        </p>
      )}
      {(hasAuthors || source) && (
        <p className="mt-2 text-(length:--pub-text-sm)/5 text-pub-muted">
          {hasAuthors && <span className="text-pub-ink">{authors}</span>}
          {hasAuthors && source && <span aria-hidden> · </span>}
          {source && (
            <span dir="auto" lang={language}>
              {source}
            </span>
          )}
        </p>
      )}
      {url && (
        <a className="pub-button mt-6" href={url} {...external}>
          {labels.read}
          <ArrowUpRight aria-hidden className="rtl:-scale-x-100" size={15} />
        </a>
      )}
    </aside>
  )
}
