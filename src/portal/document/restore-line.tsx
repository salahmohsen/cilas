'use client'

import { useTranslations } from 'next-intl'

import { Button } from '@/components/arc/button/button'

import styles from './document.module.css'

/**
 * The line after Discard: what happened, and the one move that takes it back.
 * It is the keyboard path to Restore them; the toast repeats it for the eye.
 */
export function RestoreLine({
  onRestore,
  busy,
}: {
  onRestore: (() => void) | null
  busy: boolean
}): React.JSX.Element {
  const t = useTranslations('Portal.document')
  return (
    <div role="status" className={styles.line} data-restore-line>
      <span>{t('discarded')}</span>
      {onRestore && (
        <Button type="button" variant="ghost" size="sm" loading={busy} onClick={onRestore}>
          {t('restore')}
        </Button>
      )}
    </div>
  )
}
