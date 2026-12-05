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
   * unless `glide` is false: list and grid differ in shape, so the new view fades in.
   */
  go: (href: string, options?: { during?: () => void; glide?: boolean }) => void
  pending: boolean
}

const ListMotionContext = createContext<ListMotionValue | null>(null)

/** The list's motion, for a control inside `ListMotion`. */
export const useListMotion = (): ListMotionValue => {
  const value = use(ListMotionContext)
  if (!value) throw new Error('useListMotion needs a ListMotion around it')
  return value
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

  const go: ListMotionValue['go'] = (href, { during, glide = true } = {}) => {
    from.current = glide ? glideSnapshot(itemsOf(root.current)) : null
    fade.current = !glide
    start(() => {
      during?.()
      router.replace(href, { scroll: false })
    })
  }

  // The new rows commit with the end of the transition, in the same render that sets `pending` back.
  useLayoutEffect(() => {
    if (pending) return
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
