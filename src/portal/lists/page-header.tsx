'use client'

import { Check, ChevronLeft, Link2, PanelLeft } from 'lucide-react'
import Link from 'next/link'
import { useLocale, useTranslations } from 'next-intl'
import { useEffect, useRef, useState, type ReactNode } from 'react'

import { Breadcrumb } from '@/components/arc/breadcrumb/breadcrumb'
import { Button } from '@/components/arc/button/button'
import buttonStyles from '@/components/arc/button/button.module.css'
import { PORTAL_PATH } from '@/lib/portal-path'
import { announce } from '@/portal/feedback/announce'
import { PORTAL_NAV_ID } from '@/portal/nav/fold'
import { useFoldIfAny } from '@/portal/nav/fold-state'

import styles from './page-header.module.css'
import toolbarStyles from './toolbar.module.css'

export type Crumb = { label: string; href: string }

const COPIED_MS = 2000

/** Copies the address of the view the reader is on, filters included. */
function ShareButton() {
  const t = useTranslations('Portal.header')
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const copy = async () => {
    let next: 'copied' | 'failed' = 'copied'
    try {
      await navigator.clipboard.writeText(window.location.href)
    } catch {
      next = 'failed'
    }
    setState(next)
    announce(t(next))
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setState('idle'), COPIED_MS)
  }
  const Icon = state === 'copied' ? Check : Link2
  return (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      className={styles.action}
      onClick={() => void copy()}
    >
      <Icon size={16} strokeWidth={1.75} aria-hidden />
      <span className={styles.actionLabel}>{t(state === 'idle' ? 'share' : state)}</span>
    </Button>
  )
}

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
 * (whose last crumb is the page's one `<h1>`), a muted count, then Share and at most
 * one primary action. Row two is the page's toolbar. A hairline closes the header.
 */
export function PortalPageHeader({
  title,
  crumbs = [],
  home = false,
  meta,
  share = false,
  primary,
  actions,
  trailing,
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
  share?: boolean
  primary?: { label: string; href: string; icon?: ReactNode }
  /** Quiet actions beside Share. */
  actions?: ReactNode
  /** A control after the primary action, at the row's end, such as the list's side panel toggle. */
  trailing?: ReactNode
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
          {share && <ShareButton />}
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
          {trailing}
        </div>
      </div>
      {toolbar ? (
        <div className={`${styles.toolbar} ${toolbarStyles.toolbar}`}>{toolbar}</div>
      ) : null}
    </header>
  )
}
