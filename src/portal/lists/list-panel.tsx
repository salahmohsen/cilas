'use client'

import { useSearchParams } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'

import { Skeleton } from '@/components/arc/skeleton/skeleton'
import { preloadable } from '@/lib/preloadable'

import type { ListCollection } from './groups'
import styles from './lists.module.css'
import type { ListPanelInput } from './panel-action'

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

/** A row the panel can show: its title for the header and its meta line for Details. */
export type PanelRow = { id: number; title: string; facts: readonly string[] }

/** A body the panel holds: loaded, or refused or failed. */
type Body = ReactNode | typeof FAILED
const FAILED = Symbol('failed')

/**
 * The read-only side panel of a list. The open document is in the address
 * (`?open=<id>`), which decides what shows. On a page load the server reads it under the reader's
 * access and its body comes in as `body`. A click or a J/K step after that
 * changes the address in place and loads only that document's body
 * (`loadBody`), so the list itself is not read again. A row's title
 * stays a link to the document's page: a plain click or Enter opens the panel
 * instead, which shows at once with a skeleton until the body arrives.
 */
export function ListPanel({
  collection,
  open,
  rows,
  body,
  loadBody,
}: {
  collection: ListCollection
  /** The document the address opened on the server, with its title; null when none is open or the reader may not read it. */
  open: { id: number; title: string } | null
  /** The rows shown, in order: J and K step through these. */
  rows: readonly PanelRow[]
  body: ReactNode
  /** The `listPanelAction` server action, passed by the page. */
  loadBody: (input: ListPanelInput) => Promise<ReactNode | null>
}): React.JSX.Element | null {
  const t = useTranslations('Portal.lists.panel')
  const locale = useLocale()
  const shownId = Number(useSearchParams().get('open')) || null
  const [bodies, setBodies] = useState<ReadonlyMap<number, Body>>(() =>
    open ? new Map([[open.id, body]]) : new Map(),
  )
  // A new server render (a move refreshed the page) replaces what the panel holds.
  const loading = useRef(new Set<number>())
  const [served, setServed] = useState(body)
  const [generation, setGeneration] = useState(0)
  if (served !== body) {
    setServed(body)
    setGeneration(generation + 1)
    setBodies(open ? new Map([[open.id, body]]) : new Map())
  }
  // A body asked for before that render must not replace the one it brought.
  const current = useRef(generation)
  useEffect(() => {
    current.current = generation
    loading.current.clear()
  }, [generation])
  // The panel stays mounted while it closes, so it keeps the last document's title through its exit.
  const [lastId, setLastId] = useState(shownId)
  if (shownId !== null && shownId !== lastId) setLastId(shownId)

  const load = async (id: number) => {
    if (bodies.has(id) || loading.current.has(id)) return
    loading.current.add(id)
    const asked = current.current
    const facts = rows.find((row) => row.id === id)?.facts ?? []
    let next: Body = FAILED
    try {
      next = (await loadBody({ collection, id, locale, facts: [...facts] })) ?? FAILED
    } catch {
      next = FAILED
    }
    if (asked !== current.current) return
    loading.current.delete(id)
    setBodies((held) => new Map(held).set(id, next))
  }

  // Whatever opens a document (a click, a step, Back), its body loads once.
  const loadShown = useEffectEvent((id: number) => void load(id))
  useEffect(() => {
    if (shownId !== null) loadShown(shownId)
  }, [shownId])

  // The row of the open document reads as current in the list, the grid and the table.
  useEffect(() => {
    if (shownId === null) return
    const link = titleLink(shownId)
    link?.setAttribute('aria-current', 'true')
    return () => link?.removeAttribute('aria-current')
  }, [shownId, rows])

  // Next folds `replaceState` into its router: `useSearchParams` follows, and nothing is fetched.
  const show = (id: number | null) => {
    window.history.replaceState(null, '', withOpen(id))
  }

  const mounted = useSyncExternalStore(noSubscription, yes, no)

  const onTitle = useEffectEvent((id: number) => show(id))
  useEffect(() => {
    const linkOf = (event: Event) =>
      event.target instanceof Element
        ? event.target.closest<HTMLAnchorElement>('a[data-open-id]')
        : null
    const onClick = (event: MouseEvent) => {
      const link = linkOf(event)
      if (!link || !plainClick(event)) return
      event.preventDefault()
      onTitle(Number(link.dataset.openId))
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
  }, [])

  const id = shownId ?? lastId
  if (id === null || !mounted) return null
  const position = rows.findIndex((row) => row.id === id)
  const held = bodies.get(id)
  const ready = held !== undefined && held !== FAILED
  const title = rows[position]?.title ?? (open?.id === id ? open.title : '')
  return (
    <ItemPanel
      open={shownId !== null}
      title={title}
      nav={{
        position,
        total: rows.length,
        onStep: (by) => {
          const next = rows[position + by]
          if (next) show(next.id)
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
        if (target && !target.matches('a, button, [tabindex]')) {
          target.tabIndex = -1
          target.addEventListener('blur', () => target.removeAttribute('tabindex'), { once: true })
        }
        target?.focus()
      }}
    >
      {held === FAILED ? (
        <p className={styles.next}>{t('loadError')}</p>
      ) : ready ? (
        held
      ) : (
        <Skeleton className={styles.panelSkeleton} lines={6} />
      )}
    </ItemPanel>
  )
}
