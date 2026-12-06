'use client'

import Image from 'next/image'

import {
  BookOpenText,
  FlaskConical,
  GraduationCap,
  Hammer,
  Hourglass,
  type LucideIcon,
} from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import Link from 'next/link'

import type { StudyRow } from '@/api/study-index'
import { PubChevron } from '@/components/pub-chevron'
import { localDigits } from '@/lib/digits'
import { focalPointStyle } from '@/lib/media-image'

/** A course type's mark. */
export const TYPE_ICONS: Record<string, LucideIcon> = {
  core: GraduationCap,
  thematic: BookOpenText,
  lab: FlaskConical,
  workshop: Hammer,
  short: Hourglass,
}

/** A course's term: its season and year, the year alone, or a dash. */
export const courseTerm = (row: StudyRow, locale: string) =>
  localDigits(
    row.season && row.year ? `${row.season.label} ${row.year}` : (row.year ?? '—'),
    locale,
  )

/**
 * The courses of one page of the study list as the home page's writing rows:
 * from 1024px six columns (term, title, type, who teaches, place, chevron). Under a
 * fine pointer from 768px, pointing at a row (or tabbing to it) opens it to
 * its cover, description and link while the others step back; the whole row
 * is the link to the course.
 */
export function CourseRows({ rows }: { rows: StudyRow[] }) {
  const t = useTranslations('Study.filters')
  const locale = useLocale()
  const fellowList = new Intl.ListFormat(locale, { type: 'conjunction' })
  return (
    <ul className="pub-reveal-rows" role="list">
      {rows.map((row) => (
        <li
          className="pub-reveal-row pub-study-row-item"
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
                src={row.image}
                style={focalPointStyle(row.imageFocalPoint)}
              />
            </span>
          ) : null}
          <div className="flex min-w-0 flex-col items-start gap-1 lg:contents">
            <span className="pub-reveal-meta font-mono text-(length:--pub-text-xs) leading-5 tabular-nums lg:text-(length:--pub-text-sm)/6">
              {courseTerm(row, locale)}
              <span className="lg:hidden">
                {[row.type.label, row.place].filter(Boolean).map((part) => ` · ${part}`)}
              </span>
            </span>
            <div className="pub-reveal-main">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                {/* The href already carries its locale (`/en/study/…`), so a plain link. */}
                <Link
                  className="pub-reveal-link text-(length:--pub-text-md) leading-6 font-medium"
                  href={row.href}
                >
                  <bdi>{row.title}</bdi>
                </Link>
                {row.registration?.value === 'open' ? (
                  <span className="pub-reveal-chip">{t('registration.open')}</span>
                ) : null}
              </div>
              {row.description ? (
                <p className="pub-reveal-excerpt">
                  <bdi>{row.description}</bdi>
                </p>
              ) : null}
              <span aria-hidden className="pub-reveal-cta">
                <span>{t('viewCourse')}</span>
                <PubChevron />
              </span>
            </div>
            {/* Phones read the type in the meta line above. */}
            <span className="pub-reveal-meta min-w-0 truncate text-(length:--pub-text-sm)/6 max-lg:hidden">
              <bdi>{row.type.label}</bdi>
            </span>
            <span className="pub-reveal-meta max-w-full truncate text-(length:--pub-text-sm)/6 max-lg:hidden">
              <bdi>{fellowList.format(row.fellows.map((f) => f.label))}</bdi>
            </span>
            <span className="pub-reveal-meta min-w-0 truncate text-end text-(length:--pub-text-sm)/6 whitespace-nowrap max-lg:hidden">
              <bdi>{row.place}</bdi>
            </span>
          </div>
          <PubChevron className="pub-reveal-chevron lg:mt-1" />
        </li>
      ))}
    </ul>
  )
}
