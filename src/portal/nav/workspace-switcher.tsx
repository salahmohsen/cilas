'use client'

import { Check, ChevronDown, Globe } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { PORTAL_PATH } from '@/lib/portal-path'

import { CilasLogo } from '@/components/cilas-logo'
import { DropdownMenu } from '@/components/arc/dropdown-menu/dropdown-menu'
import { Link } from '@/i18n/navigation'
import { isRtl } from '@/i18n/routing'

import { useFold } from './fold-state'
import styles from './shell.module.css'

/**
 * The name of the area you are in, as a menu: Pigeon tower (the portal) and the
 * public website. Its mark stays in the rail when it is folded, where the fold
 * button covers it; the rail is then inert here, so one control meets the keyboard.
 */
export function WorkspaceSwitcher(): React.JSX.Element {
  const t = useTranslations('Portal.workspace')
  const locale = useLocale()
  const { folded } = useFold()
  return (
    <div className={styles.workspaceSlot} inert={folded || undefined}>
      <DropdownMenu
        label={t('label')}
        dir={isRtl(locale) ? 'rtl' : 'ltr'}
        align="start"
        items={[
          {
            label: t('portal'),
            description: t('portalHint'),
            icon: <CilasLogo height={16} width={9} />,
            trailing: <Check size={14} aria-hidden="true" />,
            render: <Link href={PORTAL_PATH} aria-current="true" />,
          },
          {
            label: t('site'),
            description: t('siteHint'),
            icon: <Globe size={16} strokeWidth={1.75} />,
            render: <Link href="/" />,
          },
        ]}
        trigger={
          <button type="button" className={styles.workspace} data-portal-workspace>
            <span className={styles.workspaceMark} aria-hidden="true">
              <CilasLogo height={24} width={14} />
            </span>
            <span className={styles.wordmark}>
              <span className={styles.workspaceName}>{t('portal')}</span>
              <ChevronDown size={14} strokeWidth={1.75} aria-hidden="true" />
            </span>
          </button>
        }
      />
    </div>
  )
}
