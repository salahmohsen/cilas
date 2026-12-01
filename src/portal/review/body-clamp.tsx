'use client'

import { useEffect, useId, useRef, useState, type ReactNode } from 'react'

import styles from './review.module.css'

const FOCUSABLE =
  'a[href], area[href], button, input, select, textarea, summary, iframe, [tabindex], [contenteditable]'

/**
 * Takes what the clamp hides out of the keyboard order. A focusable element that
 * starts at or below the clip edge is made `inert`; one that shows, even in
 * part, stays reachable. `inert` set here is marked, so only this code undoes
 * it: an element that was inert before the clamp stays inert after it.
 */
function syncInert(box: HTMLElement, content: HTMLElement, clipped: boolean) {
  const edge = box.getBoundingClientRect().bottom
  for (const node of content.querySelectorAll<HTMLElement>(FOCUSABLE)) {
    const hide = clipped && node.getBoundingClientRect().top >= edge
    if (hide) {
      if (!node.inert) {
        node.inert = true
        node.dataset.clampInert = ''
      }
    } else if ('clampInert' in node.dataset) {
      node.inert = false
      delete node.dataset.clampInert
    }
  }
}

/**
 * Holds a long body to 320 px with a Show more button. The clamp is by height
 * (a body is blocks, not lines), so it is own code beside the Arc parts. The
 * clip is CSS, so the text is in the first render and in find-in-page. The
 * button shows only when the body is taller than the clamp. The box clips and
 * an uncapped inner wrapper is what the observer watches, because a box held at
 * 320 px does not change size when its content grows. Labels come from
 * the server: this file reads no messages. What the clip hides is `inert`
 * until Show more, so Tab never lands on a link nobody can see. A link that
 * moves across the clip edge with no change of size is found by an
 * intersection observer on the box.
 */
export function BodyClamp({
  children,
  showMore,
  showLess,
}: {
  children: ReactNode
  showMore: string
  showLess: string
}): React.JSX.Element {
  const [expanded, setExpanded] = useState(false)
  const [tall, setTall] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const id = useId()

  useEffect(() => {
    const node = box.current
    const content = inner.current
    if (!node || !content) return
    const measure = () => {
      setTall(content.offsetHeight > node.clientHeight + 1 || expanded)
      syncInert(node, content, !expanded)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(content)
    observer.observe(node)
    // Size is not the only thing that moves a link across the edge: a shift of position is seen here.
    const crossing = new IntersectionObserver(() => syncInert(node, content, !expanded), {
      root: node,
    })
    for (const focusable of content.querySelectorAll<HTMLElement>(FOCUSABLE))
      crossing.observe(focusable)
    return () => {
      observer.disconnect()
      crossing.disconnect()
      syncInert(node, content, false)
    }
  }, [expanded])

  return (
    <div className={styles.clampBox}>
      <div ref={box} id={id} className={styles.clamp} data-expanded={expanded || undefined}>
        <div ref={inner} className={styles.clampInner}>
          {children}
        </div>
      </div>
      {tall && (
        <button
          type="button"
          className={styles.clampButton}
          aria-expanded={expanded}
          aria-controls={id}
          onClick={() => setExpanded((open) => !open)}
        >
          {expanded ? showLess : showMore}
        </button>
      )}
    </div>
  )
}
