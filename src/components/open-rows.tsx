'use client'

import Image from 'next/image'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { useState } from 'react'

import { PubChevron } from '@/components/pub-chevron'
import { focalPointStyle, type MediaImage } from '@/lib/media-image'

/** One programme or course open for registration, its words already in the page's language. */
export type OpenRow = {
  id: string
  /** Carries its locale (`/en/study/…`). */
  href: string
  title: string
  /** "Programme" or the course's type. */
  kind: string
  programme: boolean
  /** Who teaches it, joined. */
  fellows: string
  /** "Fall 2026, Cairo". */
  when?: string
  /** "Closes January 15", or that it stays open until filled. */
  deadline: string
  image?: MediaImage
}

/**
 * Open for registration as the index pages' rows: kind, title, who teaches
 * and the deadline in its own mono column, with the cover on pointing. Tabs
 * above narrow the list to one kind. The order is the given one: programmes
 * first, then the nearest deadline.
 */
export function OpenRows({ rows }: { rows: readonly OpenRow[] }) {
  const t = useTranslations('Home')
  const kinds = [...new Set(rows.map((row) => row.kind))]
  const [kind, setKind] = useState<string | null>(null)
  const shown = kind ? rows.filter((row) => row.kind === kind) : rows

  return (
    <section className="flex flex-col">
      {kinds.length > 1 ? (
        <div className="pub-study-bar pub-article-bar border-y border-pub-rule">
          <nav aria-label={t('openFilter')} className="pub-article-tabs">
            {[null, ...kinds].map((k) => (
              <button
                aria-pressed={k === kind}
                key={k ?? ''}
                onClick={() => setKind(k)}
                type="button"
              >
                <bdi>{k ?? t('openAll')}</bdi>
              </button>
            ))}
          </nav>
        </div>
      ) : (
        <div className="border-t border-pub-rule" />
      )}
      <ul className="pub-reveal-rows" role="list">
        {shown.map((row) => (
          <li
            className="pub-reveal-row pub-open-row-item"
            data-cover={row.image ? '' : undefined}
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
                  sizes="(min-width: 80rem) 1065px, 100vw"
                  src={row.image.src}
                  style={focalPointStyle(row.image)}
                />
              </span>
            ) : null}
            <div className="flex min-w-0 flex-col items-start gap-1 lg:contents">
              <span className="pub-reveal-meta inline-flex items-center gap-2 text-(length:--pub-text-xs) leading-5 lg:text-(length:--pub-text-sm)/6">
                {row.programme ? (
                  <span aria-hidden className="size-1.5 flex-none rounded-full bg-pub-ink" />
                ) : null}
                <bdi>{row.kind}</bdi>
                <span className="font-mono tabular-nums lg:hidden">· {row.deadline}</span>
              </span>
              <div className="pub-reveal-main">
                <Link
                  className="pub-reveal-link text-(length:--pub-text-md) leading-6 font-medium"
                  href={row.href}
                >
                  <bdi>{row.title}</bdi>
                </Link>
                {row.when ? (
                  <p className="pub-reveal-excerpt">
                    <bdi>{row.when}</bdi>
                  </p>
                ) : null}
                <span aria-hidden className="pub-reveal-cta">
                  <span>{t('apply')}</span>
                  <PubChevron />
                </span>
              </div>
              <span className="pub-reveal-meta max-w-full truncate text-(length:--pub-text-sm)/6 max-lg:hidden">
                <bdi>{row.fellows}</bdi>
              </span>
              <span className="pub-reveal-meta font-mono text-(length:--pub-text-xs)/6 whitespace-nowrap tabular-nums max-lg:hidden">
                {row.deadline}
              </span>
            </div>
            <PubChevron className="pub-reveal-chevron lg:mt-1" />
          </li>
        ))}
      </ul>
    </section>
  )
}
