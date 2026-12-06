'use client'

import { useRouter } from 'next/navigation'
import { createContext, use, useLayoutEffect, useRef, useTransition, type ReactNode } from 'react'

import { appear, glideFrom, glideSnapshot } from '@/lib/glide'

import styles from './lists.module.css'

type ListMotionValue = {
  /**
   * Shows another view of the list (a tab, list or grid, the open panel) in
   * place. `during` runs inside the same transition, for an optimistic value.
   * Rows that stay glide to their new place when the server's list arrives,
   * unless `glide` is false: the views differ in shape, so the new view fades in.
   * `owns` names the address values the control sets (see `mergeHref`).
   */
  go: (
    href: string,
    options?: { during?: () => void; glide?: boolean; owns?: readonly string[] },
  ) => void
  pending: boolean
}

const ListMotionContext = createContext<ListMotionValue | null>(null)

/** The list's motion, for a control inside `ListMotion`. */
export const useListMotion = (): ListMotionValue => {
  const value = use(ListMotionContext)
  if (!value) throw new Error('useListMotion needs a ListMotion around it')
  return value
}

/**
 * The address to ask for when `href` is chosen while `pending` is still on its way.
 * The values the control owns (`owns`, such as the tab's `show`) come from `href`,
 * also when they go back to what is on screen; any other value `href` changes from
 * the address shown (`shown`) is laid over `pending`. So a tab chosen before a view
 * switch arrives keeps that view, and All after Closed goes back to All.
 */
export const mergeHref = (
  shown: string,
  pending: string,
  href: string,
  owns: readonly string[] = [],
): string => {
  const base = new URL(shown)
  const next = new URL(href, base)
  const out = new URL(pending, base)
  const keys = new Set([...owns, ...base.searchParams.keys(), ...next.searchParams.keys()])
  for (const key of keys) {
    if (!owns.includes(key) && base.searchParams.get(key) === next.searchParams.get(key)) continue
    const value = next.searchParams.get(key)
    if (value === null) out.searchParams.delete(key)
    else out.searchParams.set(key, value)
  }
  return `${out.pathname}${out.search}`
}

const itemsOf = (root: HTMLElement | null) =>
  [...(root?.querySelectorAll<HTMLElement>('[data-glide-id]') ?? [])].map(
    (el) => [el.dataset.glideId!, el] as const,
  )

/**
 * Wraps a list page: its controls change the address with `go`, and the rows
 * and group headings marked `data-glide-id` glide from where they were. A
 * search is a form that loads a new page, so typing never moves a row.
 */
export function ListMotion({ children }: { children: ReactNode }): React.JSX.Element {
  const router = useRouter()
  const [pending, start] = useTransition()
  const root = useRef<HTMLDivElement>(null)
  const from = useRef<Map<string, DOMRect> | null>(null)
  const fade = useRef(false)
  const asked = useRef<string | null>(null)

  const go: ListMotionValue['go'] = (href, { during, glide = true, owns } = {}) => {
    from.current = glide ? glideSnapshot(itemsOf(root.current)) : null
    fade.current = !glide
    const target = asked.current ? mergeHref(window.location.href, asked.current, href, owns) : href
    asked.current = target
    start(() => {
      during?.()
      router.replace(target, { scroll: false })
    })
  }

  // The new rows commit with the end of the transition, in the same render that sets `pending` back.
  useLayoutEffect(() => {
    if (pending) return
    asked.current = null
    const was = from.current
    from.current = null
    if (was) glideFrom(was, itemsOf(root.current), { fadeIn: true })
    if (fade.current) {
      fade.current = false
      const view = root.current?.querySelector('[data-view]')
      if (view) appear(view)
    }
  })

  return (
    <ListMotionContext value={{ go, pending }}>
      <div ref={root} className={styles.motion} data-pending={pending || undefined}>
        {children}
      </div>
    </ListMotionContext>
  )
}
