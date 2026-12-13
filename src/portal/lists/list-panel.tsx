'use client'

import { PanelRight } from 'lucide-react'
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

import { Button } from '@/components/arc/button/button'
import { Skeleton } from '@/components/arc/skeleton/skeleton'
import { isRtl } from '@/i18n/routing'
import { preloadable } from '@/lib/preloadable'
import { PanelNav, type ItemPanelNav } from '@/portal/panel/item-panel'

import type { ListCollection } from './groups'
import { usePanelState } from './list-panel-state'
import styles from './lists.module.css'
import type { ListPanelInput } from './panel-action'

const ItemPanel = preloadable(() => import('@/portal/panel/item-panel').then((m) => m.ItemPanel))

const noSubscription = () => () => {}
const yes = () => true
const no = () => false

/** From this width the panel sits beside the list, as Product listing's does; below it, it is a drawer or a sheet. */
const INLINE = '(width >= 1080px)'
const subscribeInline = (change: () => void) => {
  const media = matchMedia(INLINE)
  media.addEventListener('change', change)
  return () => media.removeEventListener('change', change)
}
const isInline = () => matchMedia(INLINE).matches
/** Whether the panel sits beside the list. The server renders it as not inline. */
const useInline = () => useSyncExternalStore(subscribeInline, isInline, no)

/** The side panel's element, which the header toggle controls. */
export const SIDE_PANEL_ID = 'list-side-panel'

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

/** Next folds `replaceState` into its router: `useSearchParams` follows, and nothing is fetched. */
const show = (id: number | null) => window.history.replaceState(null, '', withOpen(id))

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

/** Typing in a field types the letter; J and K step only outside one. */
const typesText = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))

/** Focus back to the row the panel was on, or to the page's heading when the row has left the list. */
const focusRow = (id: number) => {
  const target = titleLink(id) ?? document.querySelector<HTMLElement>('h1')
  if (target && !target.matches('a, button, [tabindex]')) {
    target.tabIndex = -1
    target.addEventListener('blur', () => target.removeAttribute('tabindex'), { once: true })
  }
  target?.focus()
}

/** A row the panel can show: its title for the header, its facts for Details and its applicants that wait. */
export type PanelRow = { id: number; title: string; facts: readonly string[]; applicants: number }

/** A body the panel holds: loaded, or refused or failed. */
type Body = ReactNode | typeof FAILED
const FAILED = Symbol('failed')

/**
 * The header's side panel toggle (Product listing's panel button). It opens
 * the panel on the item it showed last, else on the first item the panel can
 * show, and closes it. Its name stays the same; `aria-expanded` says the state.
 */
export function PanelToggle({
  ids,
  label,
}: {
  /** The documents the panel can show, in list order. */
  ids: readonly number[]
  label: string
}): React.JSX.Element {
  const shownId = Number(useSearchParams().get('open')) || null
  const { lastId } = usePanelState()
  const inline = useInline()
  const open = shownId !== null
  // The last item only while it is still in this view; else the first.
  const target = lastId !== null && ids.includes(lastId) ? lastId : (ids[0] ?? null)
  return (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      aria-label={label}
      aria-expanded={open}
      aria-controls={open && inline ? SIDE_PANEL_ID : undefined}
      aria-disabled={(!open && target === null) || undefined}
      data-panel-toggle
      onClick={() => {
        if (open) {
          show(null)
          return
        }
        if (target !== null) show(target)
      }}
    >
      <PanelRight size={16} strokeWidth={1.75} aria-hidden />
    </Button>
  )
}

/**
 * The read-only side panel of a list. The open document is in the address
 * (`?open=<id>`), which decides what shows. On a page load the server reads it
 * under the reader's access and its body comes in as `body`. A click or a J/K
 * step after that changes the address in place and loads only that document's
 * body (`loadBody`), so the list itself is not read again. From 1080px it sits
 * beside the list with no close button: the header toggle hides it. Below, it
 * is a drawer or a bottom sheet, which close as overlays do. A row's title
 * stays a link (the document's page, or the Inbox for an item under review)
 * for a new tab: a plain click or Enter opens the panel instead, which shows
 * at once with a skeleton until the body arrives.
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
  /** The rows the panel can show, in order: J and K step through these. */
  rows: readonly PanelRow[]
  body: ReactNode
  /** The `listPanelAction` server action, passed by the page. */
  loadBody: (input: ListPanelInput) => Promise<ReactNode | null>
}): React.JSX.Element | null {
  const t = useTranslations('Portal.lists.panel')
  const locale = useLocale()
  const rtl = isRtl(locale)
  const shownId = Number(useSearchParams().get('open')) || null
  const inline = useInline()
  const mounted = useSyncExternalStore(noSubscription, yes, no)
  const { lastId, setLastId } = usePanelState()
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
  // The panel keeps the last document through its exit, and the header toggle opens it again.
  useEffect(() => {
    if (shownId !== null && rows.some((row) => row.id === shownId)) setLastId(shownId)
  }, [shownId, rows, setLastId])

  const load = async (id: number) => {
    // A body that loaded stays; one that failed loads again when its document opens again.
    const held = bodies.get(id)
    if ((held !== undefined && held !== FAILED) || loading.current.has(id)) return
    loading.current.add(id)
    const asked = current.current
    const row = rows.find((row) => row.id === id)
    let next: Body = FAILED
    try {
      next =
        (await loadBody({
          collection,
          id,
          locale,
          facts: [...(row?.facts ?? [])],
          applicants: row?.applicants ?? 0,
        })) ?? FAILED
    } catch {
      next = FAILED
    }
    if (asked !== current.current) return
    loading.current.delete(id)
    setBodies((held) => new Map(held).set(id, next))
  }

  // Whatever opens a document (a click, a step, Back), its body loads once.
  const loadShown = useEffectEvent((id: number) => void load(id))
  // A server render resets what the panel holds (`generation`), so the open document loads again then too.
  useEffect(() => {
    if (shownId !== null) loadShown(shownId)
  }, [shownId, generation])

  // The row of the open document reads as current in the list.
  useEffect(() => {
    if (shownId === null) return
    const link = titleLink(shownId)
    link?.setAttribute('aria-current', 'true')
    return () => link?.removeAttribute('aria-current')
  }, [shownId, rows])

  const byKeyboard = useRef(false)
  const aside = useRef<HTMLElement>(null)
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
      // Enter on a title (a click with no pointer): the panel takes focus when it shows.
      byKeyboard.current = event.detail === 0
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
  const position = id === null ? -1 : rows.findIndex((row) => row.id === id)
  const first = position <= 0
  const last = position === -1 || position >= rows.length - 1
  const step = (by: 1 | -1) => {
    const next = rows[position + by]
    if (next) show(next.id)
  }

  // Inline, J and K step while the panel shows, as the drawer's do.
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
    if (typesText(event.target)) return
    if (event.key === 'Escape' && id !== null) {
      event.preventDefault()
      show(null)
      focusRow(id)
      return
    }
    const key = event.key.toLowerCase()
    if (key === 'j' && !last) step(1)
    else if (key === 'k' && !first) step(-1)
    else return
    event.preventDefault()
  })
  const inlineOpen = mounted && inline && shownId !== null
  useEffect(() => {
    if (!inlineOpen) return
    const listen = (event: KeyboardEvent) => onKey(event)
    document.addEventListener('keydown', listen)
    return () => document.removeEventListener('keydown', listen)
  }, [inlineOpen])
  useEffect(() => {
    if (!inlineOpen || !byKeyboard.current) return
    byKeyboard.current = false
    aside.current?.focus()
  }, [inlineOpen, shownId])

  if (id === null || !mounted) return null
  const held = bodies.get(id)
  const ready = held !== undefined && held !== FAILED
  const title = rows[position]?.title ?? (open?.id === id ? open.title : '')
  const nav: ItemPanelNav = {
    position,
    total: rows.length,
    onStep: step,
    link: ready ? shareLink(id) : '',
    labels: {
      previous: t('previous'),
      next: t('next'),
      position: (at, of) => t('position', { position: at, total: of }),
      copy: t('copy'),
      copied: t('copied'),
      failed: t('failed'),
    },
  }
  const content =
    held === FAILED ? (
      <p className={styles.facts}>{t('loadError')}</p>
    ) : ready ? (
      held
    ) : (
      <Skeleton className={styles.panelSkeleton} lines={6} />
    )

  if (inline) {
    if (shownId === null) return null
    return (
      <aside
        ref={aside}
        id={SIDE_PANEL_ID}
        className={styles.sidePanel}
        aria-label={title || t('label')}
        tabIndex={-1}
        data-side-panel
        dir={rtl ? 'rtl' : 'ltr'}
      >
        <div className={styles.sideHeader}>
          <PanelNav nav={nav} first={first} last={last} rtl={rtl} />
          <span className={styles.position} aria-hidden>
            {position === -1
              ? t('notInView')
              : t('position', { position: position + 1, total: rows.length })}
          </span>
        </div>
        <div className={styles.sideBody}>{content}</div>
      </aside>
    )
  }

  return (
    <ItemPanel
      open={shownId !== null}
      title={title}
      // A body that failed has no title of its own, so the header shows it then.
      titleInBody={held !== FAILED}
      nav={nav}
      onClose={() => show(null)}
      onCloseAutoFocus={(event) => {
        event.preventDefault()
        focusRow(id)
      }}
    >
      {content}
    </ItemPanel>
  )
}
