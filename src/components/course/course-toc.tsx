'use client'

import { useEffect, useState } from 'react'

/** Where a section counts as being read: this far below the top of the screen, under the header. */
const READING_LINE = 128

/**
 * laravel.com's "On this page": the course's sections as links, the one
 * being read in ink with a bar on the rail's dashed line. The current section
 * is the last whose top has passed the reading line.
 */
export function CourseToc({
  heading,
  sections,
}: {
  heading: string
  sections: ReadonlyArray<{ id: string; label: string }>
}) {
  const [active, setActive] = useState(sections[0]?.id)

  const ids = sections.map((s) => s.id).join(' ')
  useEffect(() => {
    const targets = ids
      .split(' ')
      .map((id) => document.getElementById(id))
      .filter((element): element is HTMLElement => element !== null)
    if (!targets.length) return
    let frame = 0
    const update = () => {
      frame = 0
      const passed = targets.filter((t) => t.getBoundingClientRect().top <= READING_LINE)
      setActive((passed.at(-1) ?? targets[0]!).id)
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
    }
  }, [ids])

  return (
    <nav aria-labelledby="course-toc" className="pub-course-toc">
      <h2 className="pub-course-rail-heading" id="course-toc">
        {heading}
      </h2>
      <ul role="list">
        {sections.map(({ id, label }) => (
          <li key={id}>
            <a aria-current={active === id ? 'location' : undefined} href={`#${id}`}>
              {label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}
