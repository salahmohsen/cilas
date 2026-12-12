'use client'

import { PanelLeft } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import type { ReactNode } from 'react'

import { Breadcrumb } from '@/components/arc/breadcrumb/breadcrumb'
import { PORTAL_PATH } from '@/lib/portal-path'
import { PORTAL_NAV_ID } from '@/portal/nav/fold'
import { useFoldIfAny } from '@/portal/nav/fold-state'

import { headerAction } from './header-action'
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
 * (whose last crumb is the page's one `<h1>`), a muted count, the page's filters, then its
 * actions and at most one primary action. Row two is the page's toolbar. A hairline closes the header.
 */
export function PortalPageHeader({
  title,
  crumbs = [],
  meta,
  primary,
  actions,
  trailing,
  filters,
  toolbar,
}: {
  /** The current crumb, and the page's heading. */
  title: string
  /** The crumbs between "Pigeon Tower" and the title, for a page below a section. */
  crumbs?: readonly Crumb[]
  /** A short count beside the path, such as "6 applicants · 2 waiting". */
  meta?: ReactNode
  primary?: { label: string; href: string; icon?: ReactNode }
  /** Quiet actions before the primary one. */
  actions?: ReactNode
  /** A control after the primary action, at the row's end, such as the list's side panel toggle. */
  trailing?: ReactNode
  /** Filters in row one after the count. They take the room left and scroll sideways when it is short. */
  filters?: ReactNode
  toolbar?: ReactNode
}): React.JSX.Element {
  const t = useTranslations('Portal.header')
  const locale = useLocale()
  const root = { label: t('root'), href: `/${locale}${PORTAL_PATH}` }
  const items = [root, ...crumbs, { label: title }]
  return (
    <header className={styles.bar} data-portal-page-header>
      <div className={styles.row}>
        <SidebarToggle />
        <div className={styles.path}>
          <Breadcrumb ariaLabel={t('breadcrumb')} items={items} currentIsHeading />
        </div>
        {meta ? <p className={styles.meta}>{meta}</p> : null}
        {filters ? <div className={styles.filters}>{filters}</div> : null}
        <div className={styles.end}>
          {actions}
          {primary && (
            <a href={primary.href} className={headerAction.primary}>
              {primary.icon}
              <span className={primary.icon ? styles.actionLabel : undefined}>{primary.label}</span>
            </a>
          )}
          {trailing}
        </div>
      </div>
      {toolbar ? (
        <div className={`${styles.toolbar} ${toolbarStyles.toolbar}`}>{toolbar}</div>
      ) : null}
    </header>
  )
}

/**
 * The portal home's masthead: full-bleed top band closed by a crisp hairline, with an optional
 * Cairo date eyebrow over the page's one `<h1>` and the narrow-desktop sidebar toggle inline.
 * Below 600px it collapses to the thin 36px phone row (eyebrow hidden).
 */
export function PortalHomeHeader({
  eyebrow,
  heading,
}: {
  eyebrow?: ReactNode
  heading: ReactNode
}): React.JSX.Element {
  return (
    <header className={styles.homeBar} data-portal-page-header>
      <SidebarToggle />
      <div className={styles.homeTitle}>
        {eyebrow ? <p className={styles.homeEyebrow}>{eyebrow}</p> : null}
        {heading}
      </div>
    </header>
  )
}
