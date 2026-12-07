import Image from 'next/image'
import type { CSSProperties } from 'react'

import type { PressOutlet } from '@/api/home.api'
import styles from '@/components/home/home-brands-wall.module.css'
import { logoWall, LOGO_SLOT_SECONDS } from '@/components/home/logo-wall'

/**
 * Who has written about CILAS, as laravel.com's logo wall: six cells, each
 * cycling its logos 4s apart, the cells a 0.35s wave apart. A logo rests in
 * the muted ink and shows its own colours (bright white in dark mode)
 * under the pointer. With reduced motion each cell keeps its first logo. Screen readers and the keyboard get
 * the outlets as a plain list of links instead.
 */
export function HomeBrandsWall({
  outlets,
  title,
  listLabel,
}: {
  outlets: PressOutlet[]
  title: string
  listLabel: string
}) {
  const { unique, cells, cycle } = logoWall(outlets)
  if (!unique.length) return null

  return (
    <div className="border-t border-pub-rule">
      <h2 className="sr-only">{title}</h2>
      <div className="relative p-4 sm:p-6 md:max-lg:mx-(--pub-content-padding) md:max-lg:border-x md:max-lg:border-pub-rule lg:p-0">
        {/* Black ink to the muted ink (#63635e), white kept: every logo rests in one tone. */}
        <svg aria-hidden className="absolute size-0">
          <filter colorInterpolationFilters="sRGB" id="logo-wall-sand">
            <feColorMatrix type="saturate" values="0" />
            <feComponentTransfer>
              <feFuncR tableValues="0.38823529411764707 1" type="table" />
              <feFuncG tableValues="0.38823529411764707 1" type="table" />
              <feFuncB tableValues="0.3686274509803922 1" type="table" />
            </feComponentTransfer>
          </filter>
        </svg>
        <ul aria-label={listLabel} role="list">
          {unique.map((outlet) => (
            <li key={outlet.name}>
              {outlet.href ? (
                <a
                  className="sr-only focus-visible:not-sr-only focus-visible:inline-block focus-visible:p-2 focus-visible:text-(length:--pub-text-sm) focus-visible:font-medium"
                  href={outlet.href}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  {outlet.name}
                </a>
              ) : (
                <span className="sr-only">{outlet.name}</span>
              )}
            </li>
          ))}
        </ul>
        <div
          aria-hidden
          className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 lg:px-(--pub-gutter) lg:py-8"
        >
          {cells.map((slots, c) => (
            <div className="relative h-21" key={c}>
              {slots.map((outlet, k) => (
                <div
                  className={`group/logo absolute inset-0 flex items-center justify-center ${
                    cycle ? 'logo-wall-slot pointer-events-none opacity-0' : ''
                  }`}
                  key={k}
                  style={
                    cycle
                      ? ({
                          '--cycle': `${cycle}s`,
                          animationDelay: `${-(cycle - LOGO_SLOT_SECONDS * k) + 0.35 * c}s`,
                        } as CSSProperties)
                      : undefined
                  }
                >
                  <WallLogo outlet={outlet} />
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

/** One logo, twice: the muted copy at rest, its own colours over it on hover. */
function WallLogo({ outlet }: { outlet: PressOutlet }) {
  const logo = (tone: 'rest' | 'color') =>
    outlet.logo ? (
      <Image
        alt=""
        className={`h-full w-auto max-w-36 object-contain ${tone === 'rest' ? 'logo-wall-rest' : styles.color}`}
        draggable={false}
        height={72}
        sizes="9rem"
        src={outlet.logo}
        width={320}
      />
    ) : (
      <span
        className={`flex h-full items-center text-(length:--pub-text-base) font-medium whitespace-nowrap ${tone === 'rest' ? 'text-pub-muted' : 'text-pub-ink'}`}
        dir="auto"
      >
        {outlet.name}
      </span>
    )
  const inner = (
    <span className="relative block h-8">
      <span className="block h-full transition-opacity duration-0 group-hover/logo:opacity-0 group-hover/logo:delay-200">
        {logo('rest')}
      </span>
      <span className="absolute inset-0 flex justify-center opacity-0 transition-opacity duration-200 ease-out group-hover/logo:opacity-100">
        {logo('color')}
      </span>
    </span>
  )
  // The visible copy is for the pointer; the list above serves the keyboard.
  return outlet.href ? (
    <a href={outlet.href} rel="noopener noreferrer" tabIndex={-1} target="_blank">
      {inner}
    </a>
  ) : (
    inner
  )
}
