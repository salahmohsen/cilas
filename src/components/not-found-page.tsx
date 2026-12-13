import { getLocale, getTranslations } from 'next-intl/server'

import button from '@/components/arc/button/button.module.css'
import { AuthHeading, AuthShell } from '@/components/login/auth-shell'
import { MissingPath } from '@/components/missing-path'
import { PubChevron } from '@/components/pub-chevron'
import { Link } from '@/i18n/navigation'
import { localDigits } from '@/lib/digits'
import { PageMessage } from '@/portal/feedback/page-message'

/**
 * What every `notFound()` shows. Under the public frame: laravel.com's 404,
 * the split with the pigeon tower and a band of four ways on. Under the
 * portal's frame: the words and the way home only.
 */
export async function NotFoundPage({ variant = 'public' }: { variant?: 'public' | 'portal' }) {
  const t = await getTranslations('NotFound')
  if (variant === 'portal') {
    return (
      <PageMessage title={t('title')} text={t('text')}>
        {/* A link dressed as Arc's primary button: it navigates, so it stays an <a>. */}
        <Link href="/" className={`${button.button} ${button.primary} ${button.md} no-underline`}>
          {t('home')}
        </Link>
      </PageMessage>
    )
  }

  const [header, locale] = await Promise.all([getTranslations('Header'), getLocale()])
  const ways = [
    { href: '/study', label: header('study.label') },
    { href: '/articles', label: header('articles.label') },
    { href: '/events', label: header('events.label') },
    { href: '/calendar', label: header('calendar.label') },
  ]
  return (
    <>
      <AuthShell>
        <AuthHeading
          kicker={localDigits(404, locale)}
          lead={
            <>
              {t('text')} <MissingPath />
            </>
          }
          title={t('title')}
        />
        <div className="flex flex-wrap gap-3">
          <Link className="pub-button" data-size="lg" href="/">
            {t('home')}
            <PubChevron />
          </Link>
          <Link className="pub-button" data-size="lg" data-variant="secondary" href="/study">
            {t('browse')}
          </Link>
        </div>
      </AuthShell>
      <nav aria-label={t('more')}>
        <ul className="pub-404-links">
          {ways.map((way) => (
            <li key={way.href}>
              <Link className="pub-action" href={way.href}>
                <span className="hover-underline">{way.label}</span>
                <PubChevron />
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  )
}
