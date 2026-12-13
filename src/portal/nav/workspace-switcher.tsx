'use client'

import { Check, ChevronDown, Globe, LayoutGrid } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'

import type { AdminView } from '@/access'
import { CilasLogo } from '@/components/cilas-logo'
import { DropdownMenu, type DropdownItem } from '@/components/arc/dropdown-menu/dropdown-menu'
import { Link } from '@/i18n/navigation'
import { isRtl } from '@/i18n/routing'
import { ADMIN_PATH, PORTAL_PATH } from '@/lib/portal-path'

import { useFold } from './fold-state'
import styles from './shell.module.css'
import { useWorkspaceHints } from './workspace-hints'

/**
 * The name of the area you are in, as a menu: Pigeon Tower (the portal), the
 * public website and, for an account with an admin view, the Dashboard. Each
 * says in a few words what it holds for the reader's role. Its mark stays in
 * the rail when it is folded, where the fold button covers it; the rail is then
 * inert here, so one control meets the keyboard.
 */
export function WorkspaceSwitcher({ view = null }: { view?: AdminView | null }): React.JSX.Element {
  const t = useTranslations('Portal.workspace')
  const locale = useLocale()
  const { folded } = useFold()
  const hints = useWorkspaceHints(view)
  const items: DropdownItem[] = [
    {
      label: t('portal'),
      description: hints.portal,
      icon: <CilasLogo height={16} width={9} />,
      trailing: <Check size={14} aria-hidden="true" />,
      render: <Link href={PORTAL_PATH} aria-current="true" />,
    },
    {
      label: t('site'),
      description: hints.site,
      icon: <Globe size={16} strokeWidth={1.75} />,
      render: <Link href="/" />,
    },
    ...(hints.dashboard !== null
      ? [
          {
            label: t('dashboard'),
            description: hints.dashboard,
            icon: <LayoutGrid size={16} strokeWidth={1.75} />,
            render: <a href={ADMIN_PATH} />,
          },
        ]
      : []),
  ]
  return (
    <div className={styles.workspaceSlot} inert={folded || undefined}>
      <DropdownMenu
        label={t('label')}
        dir={isRtl(locale) ? 'rtl' : 'ltr'}
        align="start"
        items={items}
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
