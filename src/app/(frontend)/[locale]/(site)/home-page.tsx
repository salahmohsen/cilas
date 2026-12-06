import { type Locale } from '@/i18n/routing'
import { pageAlternates } from '@/lib/seo'
import config from '@payload-config'
import type { Metadata } from 'next'
import { getFormatter, getLocale, getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'

import type { Reader } from '@/lib/reader'
import { getPublicEvents } from '@/api/events.api'
import { EventCarousel } from '@/components/events/event-carousel'
import { PublicEventCard } from '@/components/events/public-event-card'
import { orderEvents } from '@/lib/events'
import { getContactForm } from '@/api/contact.api'
import { getHomeFaq } from '@/api/faq.api'
import { getHomeArticles, getOpenNow, getPressOutlets } from '@/api/home.api'
import { FaqSection } from '@/components/arc/blocks/faq-section/faq-section'
import { ContactForm } from '@/components/contact/contact-form'
import { ArticlesGrid } from '@/components/article/articles-grid'
import { HomeArticles } from '@/components/home/home-articles'
import { HomeBrandsWall } from '@/components/home/home-brands-wall'
import { HomeEditorialHero } from '@/components/home/home-editorial-hero'
import { HomeOfferingsGrid } from '@/components/home/home-offerings-grid'
import { OpenNow } from '@/components/home/open-now'
import { Link } from '@/i18n/navigation'
import { toArticleCard } from '@/lib/article-cards'

/** Shared by the cached page and the signed-in one. */
export async function homeMetadata(): Promise<Metadata> {
  const locale = await getLocale()
  const [t, tf] = await Promise.all([getTranslations('Home'), getTranslations('Footer')])
  return {
    alternates: pageAlternates('', locale),
    title: { absolute: t('metaTitle') },
    description: tf('tagline'),
  }
}

/**
 * The home page: the editorial hero, the four ways to study and the press
 * wall, then what is open for registration now, the featured articles and
 * the questions people ask. `reader` is null on the cached page; the signed-in
 * page passes the account, which adds `community` courses to what is open.
 */
export async function HomePage({ locale, reader }: { locale: string; reader: Reader }) {
  const payload = await getPayload({ config })
  const [t, tArticle, tArticles, format, open, articles, outlets, contact, faq, events, tEvents] =
    await Promise.all([
      getTranslations('Home'),
      getTranslations('Article'),
      getTranslations('Articles'),
      getFormatter(),
      getOpenNow(payload, locale as Locale, reader),
      getHomeArticles(payload, locale as Locale),
      getPressOutlets(payload, locale as Locale),
      getContactForm(payload, locale as Locale),
      getHomeFaq(payload, locale as Locale),
      getPublicEvents(payload, locale as Locale),
      getTranslations('Events'),
    ])

  const now = new Date()
  const upcoming = orderEvents(events, now).upcoming.slice(0, 3)

  const toCard = (a: (typeof articles.featured)[number]) =>
    toArticleCard(a, {
      locale,
      format,
      minutesLabel: (m) => tArticle('minutes', { count: m }),
      and: tArticle('and'),
      otherCategory: tArticles('notes'),
    })
  const featured = articles.featured.map(toCard)
  const latest = articles.latest.map(toCard)

  return (
    <>
      <HomeEditorialHero
        action={
          open.length
            ? { label: t('seeOpen'), href: '/#open' }
            : // Nothing to register for: the archive of past courses instead.
              { label: t('exploreArchive'), href: '/study' }
        }
      />
      <HomeOfferingsGrid />
      <HomeBrandsWall listLabel={t('controls.outlets')} outlets={outlets} title={t('pressTitle')} />

      <div className="home-page">
        {/* With nothing open there is no section; the hero says so instead. */}
        {open.length ? <OpenNow items={open} locale={locale} /> : null}

        {upcoming.length ? (
          <section aria-labelledby="home-events" className="home-section">
            <header className="home-section-header" data-row>
              <h2 className="home-heading" id="home-events">
                {tEvents('upcoming')}
              </h2>
              <Link className="home-more" href="/events">
                {tEvents('all')}
              </Link>
            </header>
            <EventCarousel label={tEvents('upcoming')}>
              {upcoming.map((event) => (
                <div key={event.id} dir={locale === 'ar' ? 'rtl' : 'ltr'}>
                  <PublicEventCard event={event} now={now} />
                </div>
              ))}
            </EventCarousel>
          </section>
        ) : null}

        {/* What editors chose, the first set large; then the newest of the rest. */}
        {featured.length ? (
          <section aria-labelledby="home-featured" className="home-section">
            <header className="home-section-header" data-row>
              <h2 className="home-heading" id="home-featured">
                {t('featuredTitle')}
              </h2>
              <Link className="home-more" href="/articles">
                {t('allArticles')}
              </Link>
            </header>
            <ArticlesGrid
              categories={[]}
              description=""
              flush
              header={false}
              pageSize={featured.length}
              posts={featured}
              title={t('featuredTitle')}
            />
          </section>
        ) : null}

        {latest.length ? (
          <section aria-labelledby="home-latest" className="home-section">
            <header className="home-section-header" data-row>
              <h2 className="home-heading" id="home-latest">
                {t('latestTitle')}
              </h2>
              {featured.length ? null : (
                <Link className="home-more" href="/articles">
                  {t('allArticles')}
                </Link>
              )}
            </header>
            <HomeArticles posts={latest} title={t('latestTitle')} />
          </section>
        ) : null}

        {faq.length ? (
          <FaqSection
            contact={{
              label: t('faqContact'),
              description: t('faqContactText'),
              href: '#contact',
            }}
            description={t('faqText')}
            items={faq}
            layout="split"
            title={t('faqTitle')}
            variant="accordion"
          />
        ) : null}

        {contact ? (
          <div className="home-contact" id="contact">
            <ContactForm {...contact} flush />
          </div>
        ) : null}
      </div>
    </>
  )
}
