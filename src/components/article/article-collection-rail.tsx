'use client'

import { useId, useState } from 'react'

import { Link } from '@/i18n/navigation'

/** One article of the collection, as the rail lists it. */
export type CollectionEntry = {
  id: number
  /** Its place, as the page writes numbers ("01", "٠١"). */
  index: string
  title: string
  href: string
}

/** How many articles the rail shows before "Show all". */
const WINDOW = 5

/**
 * "In this collection" on the article's rail: the collection's name, then
 * its articles in order, the one being read in ink with a bar on the rail's
 * dashed line. A long collection shows five, around the current one, and a
 * button opens the rest, so the sticky rail stays short.
 */
export function ArticleCollectionRail({
  heading,
  part,
  title,
  href,
  entries,
  current,
  labels,
}: {
  heading: string
  /** "Part 1 of 7". */
  part: string
  title: string
  href: string
  entries: CollectionEntry[]
  current: number
  labels: { showAll: string; showFewer: string }
}) {
  const [open, setOpen] = useState(false)
  // The rail and the phone's block both draw it: ids of their own.
  const id = useId()
  const at = Math.max(
    0,
    entries.findIndex((e) => e.id === current),
  )
  const start = Math.min(Math.max(0, at - 2), Math.max(0, entries.length - WINDOW))
  const shown = open ? entries : entries.slice(start, start + WINDOW)
  return (
    <section aria-labelledby={`${id}-heading`} className="pub-article-collection">
      <h2 className="pub-course-rail-heading pub-article-rail-head" id={`${id}-heading`}>
        {heading}
        <span className="pub-article-count">{part}</span>
      </h2>
      <Link className="pub-article-collection-title" href={href}>
        <bdi className="hover-underline">{title}</bdi>
      </Link>
      <ol id={`${id}-list`}>
        {shown.map((e) => {
          const body = (
            <>
              <span aria-hidden className="pub-article-index">
                {e.index}
              </span>
              <span className="min-w-0">
                <bdi>{e.title}</bdi>
              </span>
            </>
          )
          return (
            <li key={e.id}>
              {e.id === current ? (
                <span aria-current="page">{body}</span>
              ) : (
                <Link href={e.href}>{body}</Link>
              )}
            </li>
          )
        })}
      </ol>
      {entries.length > WINDOW ? (
        <button
          aria-controls={`${id}-list`}
          aria-expanded={open}
          className="pub-article-toggle"
          onClick={() => setOpen((o) => !o)}
          type="button"
        >
          {open ? labels.showFewer : labels.showAll}
        </button>
      ) : null}
    </section>
  )
}
