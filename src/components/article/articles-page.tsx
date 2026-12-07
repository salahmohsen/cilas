import { type Locale } from '@/i18n/routing'
import config from '@payload-config'
import type { Metadata } from 'next'
import { getFormatter, getLocale, getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'
import { cache, Suspense } from 'react'

import { getPublicationSeo, getPublishedArticles } from '@/api/articles.api'
import { ArticleIndex, type ArticleTab } from '@/components/article/article-index'
import {
  ArticleCards,
  ArticleRows,
  LanguageChip,
  type ArticleListLabels,
} from '@/components/article/article-list'
import { EmptyState } from '@/components/arc/empty-state/empty-state'
import { FeaturedCard } from '@/components/home/home-writing'
import { WRITING_INKS } from '@/components/riso-tile'
import { Schema } from '@/components/schema'
import { articleDateLabel, toArticleCard } from '@/lib/article-cards'
import { articleListPage, articleListSelection, publicationOf } from '@/lib/articles'
import type { Reader } from '@/lib/reader'
import { absoluteUrl, itemListSchema } from '@/lib/schema'
import { scriptOf } from '@/lib/search-rows'
import type { Article } from '@/payload-types'
import { articleListMetadata } from './article-list-metadata'

const publishedFor = cache(async (locale: Locale, user: Reader) =>
  getPublishedArticles(await getPayload({ config }), locale, user),
)

/** The page metadata. Shared by the cached page and the signed-in one. */
export async function articlesMetadata(
  selected: { publication?: string; page?: string } = {},
  user: Reader = null,
): Promise<Metadata> {
  const locale = await getLocale()
  const t = await getTranslations('Articles')
  const { docs } = await publishedFor(locale as Locale, user)
  const selection = articleListSelection(docs, selected)
  const publication = selection.publication
    ? await getPublicationSeo(
        await getPayload({ config }),
        selection.publication,
        locale as Locale,
        user,
      )
    : undefined
  return articleListMetadata(selection, publication, {
    locale,
    title: t('metaTitle'),
    description: t('metaDescription'),
  })
}

/**
 * The article index, laid out as `/study` and laravel.com/blog: a header band
 * whose title and lead follow the chosen publication, one bar of publication
 * tabs and the list or grid switch, then the page's articles. `user` is null
 * on the cached page; the signed-in page passes the account, which adds the
 * `community` articles.
 */
export async function ArticlesPage({
  locale,
  selected,
  page = 1,
  user,
}: {
  locale: string
  selected?: string
  page?: number
  user: Reader
}) {
  const [t, tArticle, format] = await Promise.all([
    getTranslations('Articles'),
    getTranslations('Article'),
    getFormatter(),
  ])
  const { docs } = await publishedFor(locale as Locale, user)

  if (docs.length === 0) {
    return (
      <div className="px-4 py-24 sm:px-6">
        <EmptyState description={t('emptyText')} title={t('empty')} />
      </div>
    )
  }

  const listing = articleListPage(docs, { publication: selected, page })
  const toCard = (a: Article) => {
    const card = toArticleCard(a, {
      locale,
      format,
      minutesLabel: (m) => tArticle('minutes', { count: m }),
      and: tArticle('and'),
      otherCategory: t('notes'),
    })
    const iso = a.published_date ?? a.createdAt
    return { ...card, dateLabel: articleDateLabel(iso, locale, format) }
  }
  const featured = listing.featured.map(toCard)
  const rows = listing.rows.map(toCard)

  // Publications in first-seen order (newest article first), then the notes.
  const tabs: ArticleTab[] = [{ label: t('all') }]
  for (const a of docs) {
    const p = publicationOf(a)
    if (p && !tabs.some((tab) => tab.slug === p.slug)) tabs.push({ label: p.title, slug: p.slug })
  }
  if (docs.some((a) => !publicationOf(a))) tabs.push({ label: t('notes'), slug: 'other' })

  const chosen = listing.publication
    ? docs.map(publicationOf).find((p) => p?.slug === listing.publication)
    : undefined
  const title = listing.publication
    ? (tabs.find((tab) => tab.slug === listing.publication)?.label ?? t('title'))
    : t('title')
  // A subtitle written only in the other language would come through the
  // fallback; the index's own intro reads better under a title in this one.
  const subtitle = chosen?.subtitle?.trim()
  const lead = subtitle && scriptOf(subtitle) === locale ? subtitle : t('intro')

  const labels: ArticleListLabels = {
    read: t('readArticle'),
    language: { ar: t('language.ar'), en: t('language.en') },
  }
  const schema = itemListSchema([...featured, ...rows].map((card) => absoluteUrl(card.href)))

  return (
    <>
      {schema ? <Schema data={schema} /> : null}
      <header className="px-(--pub-content-padding) pt-12 pb-8 sm:pt-16 lg:px-(--pub-gutter) lg:pt-24 lg:pb-10">
        <h1 className="pub-study-title">
          <bdi>{title}</bdi>
        </h1>
        <p className="pub-study-lead mt-5 text-pub-secondary">
          <bdi>{lead}</bdi>
        </p>
        <p className="mt-6 font-mono text-(length:--pub-text-xs)/5 text-pub-muted tabular-nums">
          {t('count', { count: listing.total })}
        </p>
      </header>
      <Suspense>
        <ArticleIndex
          featured={
            featured.length ? (
              <div className="overflow-hidden border-b border-pub-rule">
                <ul className="pub-writing-featured" role="list">
                  {featured.map((card, i) => (
                    <FeaturedCard
                      card={card}
                      chip={<LanguageChip card={card} labels={labels} locale={locale} />}
                      date={card.dateLabel}
                      ink={card.image ? undefined : WRITING_INKS[i % WRITING_INKS.length]}
                      key={card.id}
                      readLabel={labels.read}
                    />
                  ))}
                </ul>
              </div>
            ) : null
          }
          grid={<ArticleCards cards={rows} labels={labels} locale={locale} />}
          list={<ArticleRows cards={rows} labels={labels} locale={locale} />}
          page={listing.page}
          pageCount={listing.pageCount}
          publication={listing.publication}
          tabs={tabs}
          total={listing.total}
        />
      </Suspense>
    </>
  )
}
