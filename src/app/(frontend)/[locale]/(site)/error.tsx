'use client'

import { useTranslations } from 'next-intl'

import { AuthHeading, AuthShell } from '@/components/login/auth-shell'
import { PubChevron } from '@/components/pub-chevron'
import { Link } from '@/i18n/navigation'

/** A public page that failed to render, inside the public frame: the 404's split, with a retry. */
export default function SiteError({ retry }: { error: unknown; retry: () => void }) {
  const t = useTranslations('Error')
  return (
    <AuthShell>
      <AuthHeading kicker={t('kicker')} lead={t('text')} title={t('title')} />
      <div className="flex flex-wrap gap-3">
        <button className="pub-button" data-size="lg" onClick={retry} type="button">
          {t('retry')}
        </button>
        <Link className="pub-button" data-size="lg" data-variant="secondary" href="/">
          {t('home')}
          <PubChevron />
        </Link>
      </div>
    </AuthShell>
  )
}
