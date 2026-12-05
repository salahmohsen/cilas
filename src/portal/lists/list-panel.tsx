'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useOptimistic, useRef, useSyncExternalStore, type ReactNode } from 'react'

import { Skeleton } from '@/components/arc/skeleton/skeleton'
import { preloadable } from '@/lib/preloadable'

import { useListMotion } from './list-motion'
import styles from './lists.module.css'

const ItemPanel = preloadable(() => import('@/portal/panel/item-panel').then((m) => m.ItemPanel))

const noSubscription = () => () => {}
const yes = () => true
const no = () => false

/** This list's address with `open` set to `id`, or dropped for null. Every other value stays. */
const urlWithOpen = (id: number | null) => {
  const url = new URL(window.location.href)
  if (id === null) url.searchParams.delete('open')
  else url.searchParams.set('open', String(id))
  return url
}

const withOpen = (id: number | null) => {
  const url = urlWithOpen(id)
  return `${url.pathname}${url.search}`
}

/** The whole address to share for the open document: this view, without the focus a Show more left. */
const shareLink = (id: number) => {
  const url = urlWithOpen(id)
  url.searchParams.delete('focus')
  url.hash = ''
  return url.href
}

/** A plain click opens the panel; a click with a modifier (new tab, new window) follows the link. */
const plainClick = (event: MouseEvent) =>
  event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey

const titleLink = (id: number) =>
  document.querySelector<HTMLElement>(`a[data-open-id="${CSS.escape(String(id))}"]`)

/**
 * The read-only side panel of a list. The open document is in the address
 * (`?open=<id>`), read on the server under the reader's access, and its body
 * comes in as `body`. A row's title stays a link to the document's page: a
 * plain click or Enter opens the panel instead, and the panel shows at once
 * with a skeleton until the server's body for that row arrives.
 */
export function ListPanel({
  open,
  ids,
  titles,
  body,
}: {
  /** The document the address opens, with its title; null when none is open or the reader may not read it. */
  open: { id: number; title: string } | null
  /** The rows shown, in order: J and K step through these. */
  ids: readonly number[]
  /** The title of each shown row, for the panel's header before its body arrives. */
  titles: Readonly<Record<number, string>>
  body: ReactNode
}): React.JSX.Element | null {
  const t = useTranslations('Portal.lists.panel')
  const { go } = useListMotion()
  const [shownId, setShownId] = useOptimistic<number | null>(open?.id ?? null)
  const lastId = useRef<number | null>(null)
  if (shownId !== null) lastId.current = shownId

  const show = (id: number | null) => go(withOpen(id), { during: () => setShownId(id) })

  const mounted = useSyncExternalStore(noSubscription, yes, no)

  useEffect(() => {
    const linkOf = (event: Event) =>
      event.target instanceof Element
        ? event.target.closest<HTMLAnchorElement>('a[data-open-id]')
        : null
    const onClick = (event: MouseEvent) => {
      const link = linkOf(event)
      if (!link || !plainClick(event)) return
      event.preventDefault()
      show(Number(link.dataset.openId))
    }
    // The panel's code loads when a title is about to be pressed.
    const onIntent = (event: Event) => {
      if (linkOf(event)) ItemPanel.preload()
    }
    document.addEventListener('click', onClick)
    for (const type of ['pointerover', 'focusin', 'pointerdown'])
      document.addEventListener(type, onIntent)
    return () => {
      document.removeEventListener('click', onClick)
      for (const type of ['pointerover', 'focusin', 'pointerdown'])
        document.removeEventListener(type, onIntent)
    }
  })

  // The panel stays mounted while it closes, so it keeps the last document's title through its exit.
  const id = shownId ?? lastId.current
  if (id === null || !mounted) return null
  const position = ids.indexOf(id)
  const ready = open?.id === id
  const title = (ready ? open.title : titles[id]) ?? ''
  return (
    <ItemPanel
      open={shownId !== null}
      title={title}
      nav={{
        position,
        total: ids.length,
        onStep: (by) => {
          const next = ids[position + by]
          if (next !== undefined) show(next)
        },
        link: ready ? shareLink(id) : '',
        labels: {
          previous: t('previous'),
          next: t('next'),
          position: (at, of) => t('position', { position: at, total: of }),
          copy: t('copy'),
          copied: t('copied'),
          failed: t('failed'),
        },
      }}
      onClose={() => show(null)}
      onCloseAutoFocus={(event) => {
        // Back to the row the panel was on, or to the page's heading when the row has left the list.
        event.preventDefault()
        const target =
          titleLink(id) ??
          document.querySelector<HTMLElement>('[data-list-group] h2') ??
          document.querySelector<HTMLElement>('h1')
        if (target && !target.matches('a, button, [tabindex]')) target.tabIndex = -1
        target?.focus()
      }}
    >
      {ready ? body : <Skeleton className={styles.panelSkeleton} lines={6} />}
    </ItemPanel>
  )
}
