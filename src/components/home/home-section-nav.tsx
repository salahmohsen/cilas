'use client'

import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react'

export type HomeSectionLink = { id: string; label: string }

/**
 * The section whose top has passed the middle of the window; the last one
 * once the page can scroll no further. Checked once per frame while scrolling.
 */
function useActive(ids: string[]) {
  const [active, setActive] = useState<string | undefined>(ids[0])
  useEffect(() => {
    let frame = 0
    const compute = () => {
      frame = 0
      const atBottom =
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2
      const line = window.innerHeight / 2
      let current = ids[0]
      for (const id of ids) {
        const top = document.getElementById(id)?.getBoundingClientRect().top
        if (top !== undefined && top <= line) current = id
      }
      setActive(atBottom ? ids.at(-1) : current)
    }
    const onScroll = () => {
      frame ||= requestAnimationFrame(compute)
    }
    compute()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [ids])
  return active
}

/**
 * The section a click chose. It holds while the page glides there, and lets
 * go at the person's next wheel, touch or key, so the bar does not stutter
 * through the sections in between.
 */
function usePinned() {
  const [pinned, setPinned] = useState<string>()
  useEffect(() => {
    if (!pinned) return
    const clear = () => setPinned(undefined)
    const events = ['wheel', 'touchstart', 'keydown'] as const
    for (const e of events) window.addEventListener(e, clear, { once: true, passive: true })
    return () => {
      for (const e of events) window.removeEventListener(e, clear)
    }
  }, [pinned])
  return [pinned, setPinned] as const
}

/**
 * laravel.com's "On this page": the current section in the ink, the others
 * muted, and a 3px bar over the frame's rail beside the current one. A click
 * glides to the section, focuses it and puts it in the address.
 */
export function HomeSectionNav({ label, links }: { label: string; links: HomeSectionLink[] }) {
  const [ids] = useState(() => links.map((l) => l.id))
  const active = useActive(ids)
  const [pinned, setPinned] = usePinned()
  const shown = pinned ?? active
  const items = useRef<(HTMLLIElement | null)[]>([])
  const [bar, setBar] = useState<{ top: string; height: string }>()
  const index = ids.indexOf(shown ?? '')

  useLayoutEffect(() => {
    const li = items.current[index]
    if (li)
      setBar({ top: `calc(${li.offsetTop}px - 6px)`, height: `calc(${li.offsetHeight}px + 12px)` })
  }, [index])

  const go = (event: MouseEvent<HTMLAnchorElement>, id: string) => {
    // A modified click opens the link the browser's way.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    setPinned(id)
    const el = document.getElementById(id)
    if (!el) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollIntoView({ behavior: reduce ? 'instant' : 'smooth' })
    el.tabIndex = -1
    el.focus({ preventScroll: true })
    el.addEventListener('blur', () => el.removeAttribute('tabindex'), { once: true })
    history.replaceState(history.state, '', `#${id}`)
  }

  return (
    <nav aria-label={label} className="home-section-nav relative">
      <span aria-hidden className="home-section-bar" style={bar} />
      <ul
        className="flex flex-col gap-4 [&:has(a:hover)_a:not(:hover):not([data-active])]:text-pub-secondary"
        role="list"
      >
        {links.map((link, i) => {
          const current = link.id === shown
          return (
            <li
              key={link.id}
              ref={(el) => {
                items.current[i] = el
              }}
            >
              <a
                aria-current={current ? 'location' : undefined}
                className={`relative block text-sm/5 font-medium transition-colors duration-200 ease-out after:absolute after:inset-x-0 after:-inset-y-2 hover:text-pub-ink hover:duration-100 focus-visible:duration-100 motion-reduce:transition-none ${current ? 'text-pub-ink' : 'text-pub-secondary'}`}
                data-active={current || undefined}
                href={`#${link.id}`}
                onClick={(e) => go(e, link.id)}
              >
                {link.label}
              </a>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
