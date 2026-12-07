import { type Locale } from '@/i18n/routing'
import { pageAlternates } from '@/lib/seo'
import config from '@payload-config'
import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'

import type { Reader } from '@/lib/reader'
import { getUpcomingEvents } from '@/api/events.api'
import { getContactForm } from '@/api/contact.api'
import { getHomeFaq } from '@/api/faq.api'
import { getHomeHero, getHomeWriting, getOpenNow, getPressOutlets } from '@/api/home.api'
import { FaqSection } from '@/components/arc/blocks/faq-section/faq-section'
import { ContactForm } from '@/components/contact/contact-form'
import { HomeBrandsWall } from '@/components/home/home-brands-wall'
import { HomeEditorialHero } from '@/components/home/home-editorial-hero'
import { HomeEvents } from '@/components/home/home-events'
import { HomeOfferingsGrid } from '@/components/home/home-offerings-grid'
import { HomeRegistration } from '@/components/home/home-registration'
import { HomeSection, HomeSidebarLayout } from '@/components/home/home-sidebar-layout'
import { HomeWriting } from '@/components/home/home-writing'
import { PubChevron } from '@/components/pub-chevron'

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
 * wall; then, beside "On this page", what is open for registration now, the
 * featured writing, the next events, the questions people ask and the
 * contact form. `reader` is null on the cached page; the signed-in page
 * passes the account, which adds `community` courses to what is open.
 */
export async function HomePage({ locale, reader }: { locale: string; reader: Reader }) {
  const payload = await getPayload({ config })
  const now = new Date()
  const [t, tContact, hero, open, writing, outlets, contact, faq, upcoming] = await Promise.all([
    getTranslations('Home'),
    getTranslations('Contact'),
    getHomeHero(payload, locale as Locale),
    getOpenNow(payload, locale as Locale, reader),
    getHomeWriting(payload, locale as Locale),
    getPressOutlets(payload, locale as Locale),
    getContactForm(payload, locale as Locale),
    getHomeFaq(payload, locale as Locale),
    getUpcomingEvents(payload, locale as Locale, now),
  ])
  // "On this page" lists only the sections that show.
  const sections = [
    ...(open.length ? [{ id: 'open', label: t('sections.registration.nav') }] : []),
    ...(writing.length ? [{ id: 'writing', label: t('sections.writing.nav') }] : []),
    ...(upcoming.length ? [{ id: 'events', label: t('sections.events.nav') }] : []),
    ...(faq.length ? [{ id: 'faq', label: t('sections.faq.nav') }] : []),
    ...(contact ? [{ id: 'contact', label: t('sections.contact.nav') }] : []),
  ]

  return (
    <>
      <HomeEditorialHero
        description={hero.description}
        action={
          open.length
            ? { label: t('seeOpen'), href: '/#open' }
            : // Nothing to register for: the archive of past courses instead.
              { label: t('exploreArchive'), href: '/study' }
        }
      />
      <HomeOfferingsGrid />
      <HomeBrandsWall listLabel={t('controls.outlets')} outlets={outlets} title={t('pressTitle')} />

      {/* Only the sections with something to show; with none, no split. */}
      <HomeSidebarLayout navLabel={t('sections.label')} sections={sections}>
        {open.length ? <HomeRegistration items={open} locale={locale} /> : null}
        {writing.length ? <HomeWriting articles={writing} locale={locale} /> : null}
        {upcoming.length ? <HomeEvents events={upcoming} now={now} /> : null}
        {faq.length ? (
          <HomeSection id="faq" lead={t('faqTitle')} rest={t('faqText')}>
            <div className="flex flex-col gap-8">
              <FaqSection defaultValue={[]} contact={null} header={false} items={faq} />
              {contact ? (
                <a
                  className="pub-action flex min-h-6 w-fit items-center gap-1 text-(length:--pub-text-sm)/5 font-medium text-pub-ink"
                  href="#contact"
                >
                  <span>
                    <span className="hover-underline">{t('faqContact')}</span>{' '}
                    <span className="text-pub-secondary">{t('faqContactText')}</span>
                  </span>
                  <PubChevron className="shrink-0 text-pub-secondary" />
                </a>
              ) : null}
            </div>
          </HomeSection>
        ) : null}
        {contact ? (
          <HomeSection id="contact" lead={tContact('title')} rest={tContact('text')}>
            <ContactForm {...contact} header={false} />
          </HomeSection>
        ) : null}
      </HomeSidebarLayout>
    </>
  )
}
