'use client'

import { useTranslations } from 'next-intl'

import { Button } from '@/components/arc/button/button'
import button from '@/components/arc/button/button.module.css'
import { Link } from '@/i18n/navigation'
import { PORTAL_PATH } from '@/lib/portal-path'

/** A Tower page that failed to render, inside the portal's frame: the words, a retry and the way to the Tower's home. */
export default function TowerError({ retry }: { error: unknown; retry: () => void }) {
  const t = useTranslations('Error')
  return (
    <div className="mx-auto flex min-h-centered-page max-w-xl flex-col items-center justify-center gap-8 px-6 py-16 text-center">
      <div className="flex flex-col gap-3">
        <h1 className="text-2xl font-medium text-balance text-foreground">{t('title')}</h1>
        <p className="text-pretty text-(--text-secondary)">{t('text')}</p>
      </div>
      <div className="flex flex-wrap justify-center gap-3">
        <Button variant="primary" onClick={retry}>
          {t('retry')}
        </Button>
        <Link
          href={PORTAL_PATH}
          className={`${button.button} ${button.secondary} ${button.md} no-underline`}
        >
          {t('home')}
        </Link>
      </div>
    </div>
  )
}
