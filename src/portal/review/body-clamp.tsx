'use client'

import { useEffect, useId, useRef, useState, type ReactNode } from 'react'

import styles from './review.module.css'

/**
 * Holds a long body to 320 px with a Show more button. The clamp is by height
 * (a body is blocks, not lines), so it is own code beside the Arc parts. The
 * clip is CSS, so the text is in the first render and in find-in-page. The
 * button shows only when the body is taller than the clamp. The box clips and
 * an uncapped inner wrapper is what the observer watches, because a box held at
 * 320 px does not change size when its content grows. Labels come from
 * the server: this file reads no messages.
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
    const measure = () => setTall(content.offsetHeight > node.clientHeight + 1 || expanded)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(content)
    observer.observe(node)
    return () => observer.disconnect()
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
