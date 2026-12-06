import { pageAlternates } from '@/lib/seo'
import config from '@payload-config'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'

import { getContactForm } from '@/api/contact.api'
import { getCurrentPlace } from '@/api/place.api'
import { CopyButton } from '@/components/arc/copy-button/copy-button'
import { ContactForm } from '@/components/contact/contact-form'
import { PubChevron } from '@/components/pub-chevron'
import { localeOf } from '@/i18n/routing'

export const revalidate = 3600

type Props = { params: Promise<{ locale: string }> }

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale()
  const t = await getTranslations('Contact')
  return {
    alternates: pageAlternates('/contact', locale),
    title: t('metaTitle'),
    description: t('text'),
  }
}

/**
 * Write to CILAS, laid out as laravel.com/cloud/contact: the title and lead in
 * a band, then two columns split by a hairline, how to reach the institute
 * on the start side and the Contact form from Payload on the end side.
 */
export default async function ContactPage({ params }: Props) {
  const { locale: param } = await params
  const locale = localeOf(param)
  const payload = await getPayload({ config })
  const [contact, place, t, footer] = await Promise.all([
    getContactForm(payload, locale),
    getCurrentPlace(locale),
    getTranslations('Contact'),
    getTranslations('Footer'),
  ])
  if (!contact) notFound()
  return (
    <>
      <header className="px-(--pub-content-padding) pt-16 pb-12 lg:px-(--pub-gutter) lg:pt-24 lg:pb-16">
        <h1 className="pub-page-title">{t('title')}</h1>
        <p className="pub-page-lead mt-4 max-w-xl text-pub-muted">{t('text')}</p>
      </header>
      <div className="border-t border-pub-rule lg:grid lg:grid-cols-2">
        <dl className="flex flex-col gap-8 border-b border-pub-rule px-(--pub-content-padding) py-12 lg:border-e lg:border-b-0 lg:px-(--pub-gutter) lg:py-16">
          {contact.email ? (
            <div className="flex flex-col gap-2">
              <dt className="pub-contact-term">{t('email')}</dt>
              <dd className="flex items-center gap-1">
                <a className="pub-contact-value" dir="ltr" href={`mailto:${contact.email}`}>
                  <span className="hover-underline">{contact.email}</span>
                </a>
                <CopyButton
                  copiedLabel={t('copied')}
                  iconOnly
                  label={t('copyEmail')}
                  value={contact.email}
                  variant="plain"
                />
              </dd>
            </div>
          ) : null}
          {place ? (
            <div className="flex flex-col gap-2">
              <dt className="pub-contact-term">{footer('institute')}</dt>
              <dd>
                {place.mapUrl ? (
                  <a
                    className="pub-action pub-contact-value"
                    href={place.mapUrl}
                    rel="noopener"
                    target="_blank"
                  >
                    <span className="hover-underline">{place.address}</span>
                    <PubChevron />
                  </a>
                ) : (
                  <span className="pub-contact-value">{place.address}</span>
                )}
              </dd>
            </div>
          ) : null}
        </dl>
        <div className="px-(--pub-content-padding) py-12 lg:px-(--pub-gutter) lg:py-16">
          <ContactForm {...contact} header={false} />
        </div>
      </div>
    </>
  )
}
