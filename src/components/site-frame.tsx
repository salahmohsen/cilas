import config from '@payload-config'
import { getLocale, getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'
import React from 'react'

import { getPeoplePages } from '@/api/people-pages.api'
import { getCurrentPlace } from '@/api/place.api'
import { getSocialLinks } from '@/api/social.api'
import { Schema } from '@/components/schema'
import { SiteAnnouncements } from '@/components/site-announcements'
import { SiteFooter } from '@/components/site-footer'
import { CILASSiteHeader } from '@/components/site-header'
import { localeOf } from '@/i18n/routing'
import { newsletterList } from '@/lib/newsletter-list'
import { organizationSchema, websiteSchema } from '@/lib/schema'

/** The public chrome: announcement bar, header, the page rail, footer and the JSON-LD that names the site. */
export async function SiteFrame({ children }: { children: React.ReactNode }) {
  const locale = await getLocale()
  const [t, socials, place, list, peoplePages] = await Promise.all([
    getTranslations('Meta'),
    getSocialLinks(),
    getCurrentPlace(localeOf(locale)),
    // The footer's signup shows only when there is a list to join.
    getPayload({ config }).then((payload) => newsletterList(payload)),
    getPeoplePages(),
  ])

  return (
    // [data-site-frame] turns on the public theme (public-theme.css). The rail:
    // 1280px wide, 64px from the window's edges at 1024px and up, its 1px
    // sides running unbroken through the header, the page and the footer.
    <div data-site-frame="" className="flex min-h-svh flex-col bg-pub-surface text-pub-ink">
      {/* Search engines read this, not people: the institute and the site. */}
      <Schema
        data={[
          organizationSchema({
            siteName: t('siteName'),
            description: t('description'),
            location: place ? { address: place.address, mapUrl: place.mapUrl } : undefined,
            sameAs: socials.map((s) => s.url),
          }),
          websiteSchema({ siteName: t('siteName'), locale }),
        ]}
      />
      {/* Announcements and open deadlines, across the whole width, above the header. */}
      <SiteAnnouncements locale={locale as 'en' | 'ar'} />
      <CILASSiteHeader peoplePages={peoplePages} />
      <div className="flex flex-1 flex-col lg:px-16">
        <div className="mx-auto flex w-full max-w-page flex-1 flex-col border-pub-rule pb-safe lg:border-x">
          <main className="min-h-site-frame w-full max-w-page flex-1">{children}</main>
          <SiteFooter
            peoplePages={peoplePages}
            newsletter={Boolean(list)}
            place={place}
            socials={socials}
            year={new Date().getFullYear()}
          />
        </div>
      </div>
    </div>
  )
}
