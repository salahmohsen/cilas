'use client'

import Image from 'next/image'
import { useState } from 'react'

import { CilasLogo } from '@/components/cilas-logo'
import { CardNoise } from '@/components/home/offerings-art/primitives'
import { PubChevron } from '@/components/pub-chevron'
import { Link } from '@/i18n/navigation'
import { focalPointStyle, type MediaImage } from '@/lib/media-image'

/** The offering a row belongs to, whose risograph ink its stand-in figure prints in. */
export type RegistrationTone = 'bridge' | 'thematic' | 'labs' | 'short'

/** One open programme or course, with its words already in the page's language. */
export type RegistrationRow = {
  key: string
  href: string
  title: string
  /** "01", or "٠١" on an Arabic page. */
  index: string
  /** What it is: "Programme", "Thematic Course". */
  kind: string
  /** "Programme · Closes Jan 15". */
  detail: string
  tone: RegistrationTone
  image?: MediaImage
}

/**
 * laravel.com's "Cloud" list. From 1024px: the figure of the row last pointed
 * at or focused, beside the numbered rows (`.pub-reg-list` in
 * public-theme.css). Every figure stays mounted, so a swap is instant. Below
 * 1024px: a row of cards that scrolls sideways and snaps.
 */
export function HomeRegistrationList({ rows }: { rows: RegistrationRow[] }) {
  const [active, setActive] = useState(0)
  const current = rows[active] ?? rows[0]
  if (!current) return null
  return (
    <>
      <ul
        className="pub-reg-cards -mx-(--pub-content-padding) flex snap-x snap-mandatory scroll-px-(--pub-content-padding) gap-6 overflow-x-auto px-(--pub-content-padding) sm:gap-8 lg:hidden"
        role="list"
      >
        {rows.map((row) => (
          <li className="w-72 shrink-0 snap-start" key={row.key}>
            <Link className="group flex flex-col gap-4" href={row.href}>
              <span className="pub-reg-figure relative block overflow-hidden border border-pub-rule bg-pub-surface-subtle">
                <Figure row={row} sizes="(min-width: 40rem) 30vw, 288px" />
              </span>
              <span className="flex flex-col gap-1">
                <span className="flex items-center gap-1 text-base/[1.4] font-medium text-pub-ink">
                  <span className="pub-reg-card-title">
                    <bdi>{row.title}</bdi>
                  </span>
                  <PubChevron />
                </span>
                <span className="text-sm/[1.5] text-pub-secondary tabular-nums">{row.detail}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <div className="pub-reg-grid grid gap-10 max-lg:hidden">
        <div className="flex flex-col justify-end gap-3">
          <p className="truncate font-mono text-(length:--pub-text-xs)/[1.5] font-medium text-pub-secondary uppercase">
            {current.index} · {current.kind}
          </p>
          {/* The figure links where its row does, for the pointer; the row is the keyboard's link. */}
          <Link
            aria-hidden
            className="pub-reg-figure relative block overflow-hidden border border-pub-rule bg-pub-surface-subtle"
            href={current.href}
            tabIndex={-1}
          >
            {rows.map((row, i) => (
              <span className={`absolute inset-0${i === active ? '' : ' hidden'}`} key={row.key}>
                <Figure eager row={row} sizes="(min-width: 80rem) 360px, 288px" />
              </span>
            ))}
          </Link>
        </div>
        <ul className="pub-reg-list grid gap-x-6" role="list">
          {rows.map((row, i) => (
            <li
              className="col-span-full grid grid-cols-subgrid border-b border-pub-rule last:border-b-0 first:*:-mt-1.5 first:*:pt-0 last:*:pb-0"
              key={row.key}
              onFocus={() => setActive(i)}
              onPointerEnter={() => setActive(i)}
            >
              <Link
                className="group col-span-full grid grid-cols-subgrid items-center py-4 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-pub-ink"
                href={row.href}
              >
                <span
                  className="font-mono text-(length:--pub-text-xs)/[1.5] font-medium tabular-nums"
                  data-index
                >
                  {row.index}
                </span>
                <span className="truncate text-base/[1.5] font-medium" data-lead>
                  <bdi>{row.title}</bdi>
                </span>
                <span className="ps-6 text-sm/[1.5] whitespace-nowrap tabular-nums" data-detail>
                  {row.detail}
                </span>
                <PubChevron />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </>
  )
}

/**
 * A row's figure: its cover photograph, or a flat tile in its offering's
 * risograph ink with the offering cards' film grain, a hairline inset frame
 * and its number and kind. `eager` loads a hidden figure too, so it is
 * decoded before its row is first pointed at.
 */
function Figure({ row, sizes, eager }: { row: RegistrationRow; sizes: string; eager?: boolean }) {
  if (row.image)
    return (
      <Image
        alt={row.image.alt}
        className="object-cover"
        draggable={false}
        fill
        loading={eager ? 'eager' : undefined}
        sizes={sizes}
        src={row.image.src}
        style={focalPointStyle(row.image)}
      />
    )
  return (
    <span className="pub-reg-tile" data-tone={row.tone}>
      <CardNoise />
      <CilasLogo className="pub-reg-tile-mark" height={28} width={16} />
      <span className="pub-reg-tile-label">
        {row.index} · {row.kind}
      </span>
    </span>
  )
}
