'use client'

import Image from 'next/image'
import { useLocale, useTranslations } from 'next-intl'
import Link from 'next/link'

import type { StudyRow } from '@/api/study-index'
import { courseTerm, TYPE_ICONS } from '@/components/course-rows'
import { PubChevron } from '@/components/pub-chevron'
import { RisoTile, type RisoInk } from '@/components/riso-tile'
import { focalPointStyle } from '@/lib/media-image'

/** The ink a course type's tile prints in, so neighbouring types differ. */
const TYPE_INKS: Record<string, RisoInk> = {
  core: 'cobalt',
  thematic: 'vermilion',
  lab: 'obsidian',
  workshop: 'olive',
  short: 'cobalt',
}

/**
 * A cover keeps its own shape at the card's width, from a 4:5 portrait (the
 * home page's tallest offering, 400px at 320px wide) to a 2.2:1 banner; the
 * box's max height crops anything taller. Without a known size, 4:3.
 */
const coverRatio = (row: StudyRow) =>
  row.imageWidth && row.imageHeight
    ? Math.min(Math.max(row.imageWidth / row.imageHeight, 0.8), 2.2)
    : 4 / 3

/**
 * One page of the study list as the home page's offering cards: one column on
 * phones, two from 768px, four from 1280px, in boxes of one height with
 * hairline-collapsed borders. Each cover is as tall as its shape asks, up to
 * the cap; a course without one prints its type's risograph tile.
 */
export function StudyGrid({ rows }: { rows: StudyRow[] }) {
  const t = useTranslations('Study.filters')
  const locale = useLocale()
  return (
    <div className="overflow-hidden">
      <ul className="pub-study-grid" role="list">
        {rows.map((row) => {
          const term = courseTerm(row, locale)
          const Icon = TYPE_ICONS[row.type.value]
          return (
            <li className="pub-study-card" key={row.id}>
              <Link
                className="group flex h-full flex-col focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-pub-ink"
                href={row.href}
              >
                <div
                  aria-hidden
                  className={`pub-study-card-media ${row.image ? '' : 'pub-study-card-media-default'}`}
                  style={row.image ? { aspectRatio: String(coverRatio(row)) } : undefined}
                >
                  {row.image ? (
                    <Image
                      alt=""
                      className="object-cover"
                      fill
                      sizes="(min-width: 80rem) 320px, (min-width: 48rem) 50vw, 100vw"
                      src={row.image}
                      style={focalPointStyle(row.imageFocalPoint)}
                    />
                  ) : (
                    <RisoTile
                      foot={term}
                      ink={TYPE_INKS[row.type.value] ?? 'cobalt'}
                      label={row.type.label}
                    >
                      {Icon ? (
                        <Icon
                          aria-hidden
                          className="pub-study-tile-mark"
                          size={40}
                          strokeWidth={1.25}
                        />
                      ) : null}
                    </RisoTile>
                  )}
                </div>
                <div className="pub-study-card-body">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-(length:--pub-text-xs)/5 text-pub-muted tabular-nums">
                    <span>
                      {row.type.label} · {term}
                    </span>
                    {row.registration?.value === 'open' ? (
                      <span className="pub-study-chip">{t('registration.open')}</span>
                    ) : null}
                  </p>
                  <h3
                    className="pub-study-card-title line-clamp-2 font-sans font-medium text-pretty text-pub-ink group-hover:underline"
                    dir="auto"
                  >
                    {row.title}
                  </h3>
                  {row.description ? (
                    <p
                      className="pub-study-card-excerpt line-clamp-2 text-pretty text-pub-secondary"
                      dir="auto"
                    >
                      {row.description}
                    </p>
                  ) : null}
                </div>
                <div className="pub-study-card-footer">
                  <span className="inline-flex items-center gap-1 text-(length:--pub-text-sm)/5 font-medium text-pub-ink">
                    <span className="hover-underline">{t('viewCourse')}</span>
                    <PubChevron className="text-pub-secondary group-hover:translate-x-px rtl:group-hover:-translate-x-px" />
                  </span>
                </div>
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
