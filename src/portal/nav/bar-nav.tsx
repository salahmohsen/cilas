'use client'

import { Ellipsis } from 'lucide-react'
import { usePathname } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import type { Ref } from 'react'

import { Link } from '@/i18n/navigation'

import styles from './bottom-bar.module.css'
import { NAV_ICONS } from './nav-icons'
import { NavCountChip, NavCountSpoken } from './nav-counts'
import type { PortalNavItem } from './portal-nav'
import { isCurrentInSheet, isCurrentItem, type SpaceLink } from './space-links'
import { useBarSize } from './use-bar-size'

/**
 * The bar itself: the top nav items and a More button in a flat row docked on the bottom edge.
 * It shrinks while the page scrolls down and grows back on scroll up (`use-bar-size.ts`). More is
 * current for a page that lives in its sheet, which the bar's owner opens.
 */
export function BarNav({
  items,
  sheet,
  more,
}: {
  items: PortalNavItem[]
  /** What the More sheet lists: More is current for a page that is one of these. */
  sheet: { items: PortalNavItem[]; spaces: SpaceLink[] }
  more: {
    ref: Ref<HTMLButtonElement>
    open: boolean
    /** The pointer or focus is near: load the sheet. */
    onIntent: () => void
    onOpen: () => void
  }
}) {
  const t = useTranslations('Portal')
  const locale = useLocale()
  const pathname = usePathname() ?? ''
  const bar = useBarSize(pathname)
  const underMore = isCurrentInSheet(pathname, locale, sheet)
  return (
    <nav
      ref={bar.ref}
      aria-label={t('nav.label')}
      className={styles.bar}
      data-portal-bar
      data-size={bar.size}
      onFocus={(event) => {
        if (event.target.matches(':focus-visible')) bar.full()
      }}
      onClick={bar.full}
    >
      <ul className={styles.list}>
        {items.map((item) => {
          const Icon = NAV_ICONS[item.icon]
          return (
            <li key={item.key}>
              <Link
                href={item.href}
                className={styles.item}
                data-portal-item
                data-group={item.group}
                aria-current={isCurrentItem(pathname, locale, item) ? 'page' : undefined}
              >
                <Icon size={22} strokeWidth={1.75} className={styles.icon} aria-hidden="true" />
                <span className="sr-only">
                  {t(item.labelKey)}
                  <NavCountSpoken itemKey={item.key} />
                </span>
                <span className={styles.label} aria-hidden="true">
                  {t(item.labelKey)}
                </span>
                <NavCountChip itemKey={item.key} className={styles.count} />
              </Link>
            </li>
          )
        })}
        <li>
          <button
            ref={more.ref}
            type="button"
            className={styles.item}
            aria-current={underMore ? true : undefined}
            aria-expanded={more.open}
            aria-haspopup="dialog"
            onPointerEnter={more.onIntent}
            onFocus={more.onIntent}
            onPointerDown={more.onIntent}
            onClick={more.onOpen}
          >
            <Ellipsis
              size={22}
              strokeWidth={1.75}
              className={`${styles.icon} ${styles.dots}`}
              aria-hidden="true"
            />
            <span className={styles.label}>{t('nav.more')}</span>
          </button>
        </li>
      </ul>
    </nav>
  )
}
