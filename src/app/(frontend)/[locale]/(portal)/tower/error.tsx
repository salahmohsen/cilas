'use client'

import { useTranslations } from 'next-intl'

import { Button } from '@/components/arc/button/button'
import button from '@/components/arc/button/button.module.css'
import { Link } from '@/i18n/navigation'
import { PORTAL_PATH } from '@/lib/portal-path'
import { PageMessage } from '@/portal/feedback/page-message'

/** A Tower page that failed to render, inside the portal's frame: the words, a retry and the way to the Tower's home. */
export default function TowerError({ retry }: { error: unknown; retry: () => void }) {
  const t = useTranslations('Error')
  return (
    <PageMessage title={t('title')} text={t('text')}>
      <Button variant="primary" onClick={retry}>
        {t('retry')}
      </Button>
      <Link
        href={PORTAL_PATH}
        className={`${button.button} ${button.secondary} ${button.md} no-underline`}
      >
        {t('home')}
      </Link>
    </PageMessage>
  )
}
