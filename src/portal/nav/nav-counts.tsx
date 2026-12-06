'use client'

import { useLocale, useTranslations } from 'next-intl'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

import { unreadCount } from '@/lib/unread-count'
import { subscribeFocusRefresh } from '@/portal/needs/focus-refresh'
import type { PortalCounts } from '@/portal/one-inbox/inbox-badge'
import { subscribeCountsRefresh } from '@/portal/needs/work-refresh'

import type { PortalNavItem } from './portal-nav'
import styles from './shell.module.css'

/**
 * The number each nav item shows, from the reader's counts: the one table. An
 * item with no row has no number. A later item with a count adds one row.
 */
const COUNT_OF: Partial<Record<PortalNavItem['key'], (counts: PortalCounts) => number | null>> = {
  inbox: (counts) => counts.inbox,
  articles: (counts) => counts.by.ownArticles ?? null,
  courses: (counts) => counts.by.ownCourses ?? null,
  applicants: (counts) => counts.by.applicants ?? null,
}

const NavCountsContext = createContext<PortalCounts | null>(null)

export function NavCountsProvider({ children }: { children: ReactNode }) {
  const [counts, setCounts] = useState<PortalCounts | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    let loading = false
    let pendingWork = false

    const load = async () => {
      if (loading || signal.aborted) return
      loading = true
      try {
        const response = await fetch('/api/portal/counts', {
          signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
          priority: 'low',
        })
        const next = response.ok ? ((await response.json()) as PortalCounts) : null
        if (!signal.aborted) setCounts(next)
      } catch {
        if (!signal.aborted) setCounts(null)
      } finally {
        loading = false
        // A work event during a fetch may be newer than the response. Take one trailing read.
        if (pendingWork) {
          pendingWork = false
          void load()
        }
      }
    }

    void load()
    const unsubscribe = subscribeCountsRefresh(() => {
      if (loading) pendingWork = true
      else void load()
    })
    const unsubscribeFocus = subscribeFocusRefresh(load, () => !loading)
    return () => {
      controller.abort()
      unsubscribe()
      unsubscribeFocus()
    }
  }, [])

  return <NavCountsContext value={counts}>{children}</NavCountsContext>
}

/** The item's number, or null while loading, after failure, or when the item has no count. */
export const useNavCount = (key: PortalNavItem['key']): number | null => {
  const counts = useContext(NavCountsContext)
  return counts ? (COUNT_OF[key]?.(counts) ?? null) : null
}

/** The number as the nav writes it, in the page's digits; `null` for no number or 0. "9+" reads "more than 9" (`unreadCount`). */
const useCountWords = (key: PortalNavItem['key']) => {
  const t = useTranslations('Portal.nav')
  const locale = useLocale()
  const count = useNavCount(key)
  return count && count > 0
    ? unreadCount(count, locale, {
        some: (values) => t('count', values),
        many: (values) => t('countMany', values),
      })
    : null
}

/** The Inbox has no work to number, and an update in it is unread: it shows a dot. */
const useUpdatesDot = (key: PortalNavItem['key']) => {
  const counts = useContext(NavCountsContext)
  return key === 'inbox' && Boolean(counts?.inboxUpdatesUnread) && !counts?.inbox
}

/**
 * The count text follows the label in the same visually hidden element. This keeps the
 * accessible name "Inbox, 3 tasks", or "Inbox, unread updates" for the dot; while empty,
 * the only spoken text is "Inbox".
 */
export function NavCountSpoken({ itemKey }: { itemKey: PortalNavItem['key'] }) {
  const t = useTranslations('Portal.nav')
  const words = useCountWords(itemKey)
  const dot = useUpdatesDot(itemKey)
  return words?.spoken ?? (dot ? t('updatesUnread') : null)
}

/** Reserve the chip's space before the fetch, with no additional accessible text. */
export function NavCountChip({
  itemKey,
  className,
}: {
  itemKey: PortalNavItem['key']
  /** Placement by the caller: the chip is the same everywhere else. */
  className?: string
}) {
  const words = useCountWords(itemKey)
  const dot = useUpdatesDot(itemKey)
  if (!COUNT_OF[itemKey]) return null
  return (
    <span
      className={className ? `${styles.navCount} ${className}` : styles.navCount}
      data-nav-count={words ? '' : undefined}
      data-nav-dot={dot ? '' : undefined}
      aria-hidden="true"
      dir="ltr"
    >
      {words?.shown}
    </span>
  )
}
