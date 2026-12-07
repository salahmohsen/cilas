import { CAIRO, cairoNoon } from '@/lib/cairo-day'
import { type Locale } from '@/i18n/routing'
import { pageAlternates } from '@/lib/seo'
import config from '@payload-config'
import type { Metadata } from 'next'
import { getFormatter, getLocale, getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'

import type { Reader } from '@/lib/reader'
import { getOpenNow } from '@/api/home.api'
import { OpenRows, type OpenRow } from '@/components/open-rows'
import { Link } from '@/i18n/navigation'
import { numberingSystemOf } from '@/lib/digits'

/** Shared by the cached page and the signed-in one. */
export async function openMetadata(): Promise<Metadata> {
  const locale = await getLocale()
  const t = await getTranslations('Home')
  return {
    alternates: pageAlternates('/apply', locale),
    title: t('openTitle'),
    description: t('openText'),
  }
}

/**
 * Open for registration: every programme and course that can still be
 * joined, programmes (the Bridge) first, then courses by the nearest
 * deadline. The header's Apply leads here while anything is open. `reader`
 * is null on the cached page; the signed-in page passes the account, which
 * adds `community` courses.
 */
export async function OpenPage({ locale, reader }: { locale: string; reader: Reader }) {
  const payload = await getPayload({ config })
  const [t, format, items] = await Promise.all([
    getTranslations('Home'),
    getFormatter(),
    getOpenNow(payload, locale as Locale, reader),
  ])
  const day = (iso: string) =>
    format.dateTime(cairoNoon(iso), {
      day: 'numeric',
      month: 'long',
      timeZone: CAIRO,
      numberingSystem: numberingSystemOf(locale),
    })
  const and = locale === 'ar' ? ' و' : ' & '

  const rows: OpenRow[] = items.map((item, i) => ({
    id: `${item.kind}-${i}`,
    href: `/${locale}${item.href}`,
    title: item.title,
    kind: item.kind === 'programme' ? t('programme') : (item.type ?? t('programme')),
    programme: item.kind === 'programme',
    fellows: item.fellows?.length ? item.fellows.join(and) : 'CILAS',
    when: item.when,
    deadline: item.deadline ? t('closesOn', { date: day(item.deadline) }) : t('noDeadline'),
    image: item.image,
  }))

  return (
    <>
      <header className="px-(--pub-content-padding) pt-12 pb-8 sm:pt-16 lg:px-(--pub-gutter) lg:pt-24 lg:pb-10">
        <h1 className="pub-study-title">{t('openTitle')}</h1>
        <p className="pub-study-lead mt-5 text-pub-secondary">
          {rows.length ? t('openText') : t('noneOpen')}
        </p>
        {rows.length ? null : (
          <Link className="pub-button mt-8" href="/study">
            {t('browseCourses')}
          </Link>
        )}
      </header>
      {rows.length ? <OpenRows rows={rows} /> : null}
    </>
  )
}
