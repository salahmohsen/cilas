'use client'

import { useEffect, useRef, useState } from 'react'

import { SideCardApply } from '@/components/side-card'

import { newTab } from '@/lib/new-tab'

/**
 * Applying, kept in reach once the course details have scrolled away: on wide
 * screens a block that sticks at the end of the side column, on narrow ones a
 * bar along the bottom of the screen. It stays out of sight while the details'
 * own Apply button is still on screen, so the button never shows twice.
 * While the bottom bar shows, toasts rise above it (--toast-stack-offset).
 */
export function RegisterBar({
  primaryIds,
  variant,
  status,
  price,
  applyLabel,
  applyUrl,
  tone = 'default',
}: {
  primaryIds: readonly string[]
  variant: 'side' | 'bar'
  /** `public`: the public site's monochrome bar (`.pub-course-register` in public-theme.css). */
  tone?: 'default' | 'public'
  status: string
  price?: string | null
  applyLabel: string
  applyUrl: string
}) {
  const [shown, setShown] = useState(false)
  const bar = useRef<HTMLDivElement>(null)

  const primaryKey = primaryIds.join(' ')
  useEffect(() => {
    // The details' Apply buttons (one per layout; only the visible one counts).
    const buttons = primaryKey
      .split(' ')
      .map((id) => document.getElementById(id))
      .filter((element): element is HTMLElement => element !== null)
    if (!buttons.length) return
    const update = () => {
      const visible = buttons.filter((b) => b.offsetParent !== null)
      setShown(visible.length > 0 && visible.every((b) => b.getBoundingClientRect().bottom < 0))
    }
    const observer = new IntersectionObserver(update)
    buttons.forEach((b) => observer.observe(b))
    window.addEventListener('resize', update)
    update()
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [primaryKey])

  useEffect(() => {
    const node = bar.current
    if (variant !== 'bar' || !shown || !node) return
    const root = document.documentElement.style
    const prior = root.getPropertyValue('--toast-stack-offset')
    const measure = () =>
      root.setProperty('--toast-stack-offset', `${node.getBoundingClientRect().height}px`)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => {
      observer.disconnect()
      if (prior) root.setProperty('--toast-stack-offset', prior)
      else root.removeProperty('--toast-stack-offset')
    }
  }, [shown, variant])

  return (
    <div
      ref={bar}
      aria-hidden={!shown || undefined}
      className={tone === 'public' ? 'course-register pub-course-register' : 'course-register'}
      data-shown={shown || undefined}
      data-variant={variant}
      inert={!shown}
    >
      {variant === 'side' ? (
        <SideCardApply
          applyLabel={applyLabel}
          applyUrl={applyUrl}
          newTab={Boolean(newTab(applyUrl).target)}
          open
          price={price}
          status={status}
        />
      ) : (
        <>
          <div className="min-w-0">
            <span className="course-status" data-open>
              {status}
            </span>
            {price ? <span className="course-register-price">{price}</span> : null}
          </div>
          <a className="course-apply" href={applyUrl} {...newTab(applyUrl)}>
            {applyLabel}
          </a>
        </>
      )}
    </div>
  )
}
