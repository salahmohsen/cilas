import Image from 'next/image'
import Link from 'next/link'
import type { ReactNode } from 'react'

import { PubChevron } from '@/components/pub-chevron'
import { focalPointStyle, type FocalPoint } from '@/lib/media-image'

/** A section shows this many rows until the reader asks for the rest. */
export const PERSON_ROWS_SHOWN = 12

/** One piece of a person's work as their page lists it: every label already in the page's language and digits. */
export type PersonRow = {
  id: string
  href: string
  title: string
  /** The date or term in the first column; `dateTime` makes it a `<time>`. */
  when: string
  dateTime?: string
  /** The course type, publication, credit or event type. */
  kind?: string
  /** The place, original author, venue or reading time. */
  aside?: string
  /** Set the aside in figures (a reading time). */
  asideFigures?: boolean
  /** Beside the title, such as the language chip. */
  chip?: ReactNode
  excerpt?: string
  image?: FocalPoint & { src: string }
}

/**
 * A person's work as the index pages' rows, in the two-thirds column: five
 * columns on fixed rails (when, title, kind, aside, chevron) once the column
 * is wide enough, so each column lines up across every section of the page;
 * a narrower column reads the kind and aside beside the date. Rows past the
 * first twelve stay in the HTML and show when their section is expanded.
 */
export function PersonRows({ rows, action }: { rows: PersonRow[]; action: string }) {
  return (
    <ul className="pub-reveal-rows" role="list">
      {rows.map((row, i) => (
        <li
          className="pub-reveal-row pub-person-row"
          data-cover={row.image ? '' : undefined}
          data-extra={i >= PERSON_ROWS_SHOWN ? '' : undefined}
          key={row.id}
        >
          {row.image ? (
            <span aria-hidden className="pub-reveal-cover">
              <Image
                alt=""
                className="object-cover"
                decoding="async"
                fill
                loading="lazy"
                sizes="(min-width: 64rem) 66vw, 100vw"
                src={row.image.src}
                style={focalPointStyle(row.image)}
              />
            </span>
          ) : null}
          <div className="pub-person-row-body">
            <span className="pub-reveal-meta pub-person-row-when">
              {row.dateTime ? <time dateTime={row.dateTime}>{row.when}</time> : row.when}
              <span className="pub-person-row-inline">
                {[row.kind, row.aside].filter(Boolean).map((part) => (
                  <bdi key={part}>{` · ${part}`}</bdi>
                ))}
              </span>
            </span>
            <div className="pub-reveal-main">
              <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                <Link className="pub-reveal-link min-w-0" href={row.href}>
                  <h3 className="pub-article-title font-sans text-(length:--pub-text-md) leading-6 font-medium">
                    <bdi>{row.title}</bdi>
                  </h3>
                </Link>
                {row.chip}
              </div>
              {row.excerpt ? (
                <p className="pub-reveal-excerpt">
                  <bdi>{row.excerpt}</bdi>
                </p>
              ) : null}
              <span aria-hidden className="pub-reveal-cta">
                <span>{action}</span>
                <PubChevron />
              </span>
            </div>
            <span className="pub-reveal-meta pub-person-row-col truncate text-(length:--pub-text-sm)/6">
              <bdi>{row.kind}</bdi>
            </span>
            <span
              className={`pub-reveal-meta pub-person-row-col truncate text-end text-(length:--pub-text-sm)/6 ${row.asideFigures ? 'font-mono tabular-nums' : ''}`}
            >
              <bdi>{row.aside}</bdi>
            </span>
          </div>
          <PubChevron className="pub-reveal-chevron" />
        </li>
      ))}
    </ul>
  )
}
