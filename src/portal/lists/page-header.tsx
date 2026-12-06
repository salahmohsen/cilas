'use client'

import { ChevronLeft, PanelLeft } from 'lucide-react'
import Link from 'next/link'
import { useLocale, useTranslations } from 'next-intl'
import type { ReactNode } from 'react'

import { Breadcrumb } from '@/components/arc/breadcrumb/breadcrumb'
import buttonStyles from '@/components/arc/button/button.module.css'
import { PORTAL_PATH } from '@/lib/portal-path'
import { PORTAL_NAV_ID } from '@/portal/nav/fold'
import { useFoldIfAny } from '@/portal/nav/fold-state'

import styles from './page-header.module.css'
import toolbarStyles from './toolbar.module.css'

export type Crumb = { label: string; href: string }

/** Between 700 and 899px the rail starts folded; this opens it from the page. Hidden at every other width. */
function SidebarToggle() {
  const t = useTranslations('Portal.fold')
  const fold = useFoldIfAny()
  if (!fold) return null
  return (
    <button
      type="button"
      className={styles.toggle}
      data-portal-header-toggle
      aria-controls={PORTAL_NAV_ID}
      aria-expanded={!fold.folded}
      aria-label={t(fold.folded ? 'unfold' : 'fold')}
      onClick={fold.toggle}
    >
      <PanelLeft size={16} strokeWidth={1.75} aria-hidden />
    </button>
  )
}

/**
 * The one header of every Pigeon Tower page. Row one: the sidebar toggle, the path
 * (whose last crumb is the page's one `<h1>`), a muted count, then the page's actions
 * and at most one primary action. Row two is the page's toolbar. A hairline closes the header.
 */
export function PortalPageHeader({
  title,
  crumbs = [],
  home = false,
  meta,
  primary,
  actions,
  toolbar,
}: {
  /** The current crumb, and the page's heading. */
  title: string
  /** The crumbs between "Pigeon Tower" and the title, for a page below a section. */
  crumbs?: readonly Crumb[]
  /** The portal's own front page: its title is the root, so no crumb stands before it. */
  home?: boolean
  /** A short count beside the path, such as "6 applicants · 2 waiting". */
  meta?: ReactNode
  primary?: { label: string; href: string; icon?: ReactNode }
  /** Quiet actions before the primary one. */
  actions?: ReactNode
  toolbar?: ReactNode
}): React.JSX.Element {
  const t = useTranslations('Portal.header')
  const locale = useLocale()
  const root = { label: t('root'), href: `/${locale}${PORTAL_PATH}` }
  const items = home ? [{ label: title }] : [root, ...crumbs, { label: title }]
  const back = crumbs.at(-1)
  return (
    <header className={styles.bar} data-portal-page-header>
      <div className={styles.row}>
        <SidebarToggle />
        {back && (
          <Link className={styles.back} href={back.href} aria-label={t('back', { to: back.label })}>
            <ChevronLeft size={16} strokeWidth={1.75} aria-hidden />
          </Link>
        )}
        <div className={styles.path}>
          <Breadcrumb ariaLabel={t('breadcrumb')} items={items} currentIsHeading />
        </div>
        {meta ? <p className={styles.meta}>{meta}</p> : null}
        <div className={styles.end}>
          {actions}
          {primary && (
            <a
              href={primary.href}
              className={`${buttonStyles.button} ${buttonStyles.primary} ${buttonStyles.sm} ${styles.action}`}
            >
              {primary.icon}
              <span className={primary.icon ? styles.actionLabel : undefined}>{primary.label}</span>
            </a>
          )}
        </div>
      </div>
      {toolbar ? (
        <div className={`${styles.toolbar} ${toolbarStyles.toolbar}`}>{toolbar}</div>
      ) : null}
    </header>
  )
}
