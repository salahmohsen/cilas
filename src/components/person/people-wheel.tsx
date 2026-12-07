'use client'

import { detailPath } from '@/lib/paths'

import { ChevronDown, ChevronRight, ChevronUp } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { useState, useSyncExternalStore, type ReactNode } from 'react'

import { Combobox } from '@/components/arc/combobox/combobox'
import { personAvatarSeed } from '@/lib/avatar'
import { localDigits } from '@/lib/digits'
import { WheelCarousel } from '@/components/ui/wheel-carousel'
import { Link } from '@/i18n/navigation'
import styles from './people-wheel.module.css'

/** One line of a person's panel: a course, a cohort, a role. */
export type WheelLine = {
  key: string
  title: string
  sub?: string
  href?: string
  icon?: ReactNode
}

export type WheelPerson = {
  id: number
  slug: string
  name: string
  photo?: { url: string; alt: string; focalX?: number | null; focalY?: number | null }
  /** The small line above the name: "Fellow", "Trustee". */
  eyebrow: string
  /** All of them: the panel shows the first few and links the rest to the profile. */
  lines: WheelLine[]
  /** The start of their bio, as plain text. */
  bio: string
}

/** How many lines the panel lists before "+ n more". */
const LINES_SHOWN = 4

/**
 * The wheel's arc on each stage. The wide stage sits beside the panel; the
 * narrow one is shorter, so the panel starts close under it. The names hang
 * far enough from the start edge that the arc never cuts the near ones.
 */
const WIDE = '(min-width: 64rem)'
const ARC = {
  wide: { radius: 240, spacing: 13, apexInset: 18 },
  narrow: { radius: 180, spacing: 14, apexInset: 22 },
}
const subscribeWide = (change: () => void) => {
  const media = matchMedia(WIDE)
  media.addEventListener('change', change)
  return () => media.removeEventListener('change', change)
}
const isWide = () => matchMedia(WIDE).matches
const serverWide = () => true

/** A name as typed without hamza forms, taa marbuta or vowel marks, so "احمد" finds "أحمد". */
const plainArabic = (name: string) =>
  name.replace(/[ً-ْٰ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')

/**
 * People on Componentry's wheel, with a bar to step through them or jump to
 * a name: turn it (scroll, drag, arrow keys or the bar) and the panel beside
 * it shows who is at the marker, their place at CILAS, the start of their
 * bio and a link to their page.
 */
export function PeopleWheel({
  people,
  namespace,
  tabs,
}: {
  people: WheelPerson[]
  /** Its messages: wheel, announce ({name}, {n}, {total}), lines ({count}) and profile. */
  namespace: 'Fellows' | 'Cilasians' | 'Governance'
  /** The links to the other people pages, at the start of the bar. */
  tabs?: ReactNode
}) {
  const t = useTranslations(namespace)
  const tp = useTranslations('People')
  const locale = useLocale()
  const wide = useSyncExternalStore(subscribeWide, isWide, serverWide)
  const [index, setIndex] = useState(0)
  const person = people[index]
  if (!person) return null

  const total = people.length
  const step = (by: number) => setIndex((i) => (((i + by) % total) + total) % total)
  const digits = Math.max(3, String(total).length)
  const position = localDigits(
    `${String(index + 1).padStart(digits, '0')} / ${String(total).padStart(digits, '0')}`,
    locale,
  )
  const profile = detailPath('people', String(person.slug))
  const more = person.lines.length - LINES_SHOWN

  return (
    <>
      <div className={`pub-study-bar ${styles.bar} border-b border-pub-rule`}>
        {tabs}
        <div className={styles.barEnd}>
          <div className={styles.jump}>
            <Combobox
              emptyMessage={tp('noMatches')}
              label={tp('jump')}
              onValueChange={(id) => {
                const found = people.findIndex((p) => String(p.id) === id)
                if (found >= 0) setIndex(found)
              }}
              openOnEmpty={false}
              options={people.map((p) => ({
                value: String(p.id),
                label: p.name,
                keywords: [plainArabic(p.name)],
              }))}
              placeholder={tp('jumpPlaceholder')}
              // A jump field, not a choice: it empties after each jump.
              value=""
            />
          </div>
          <p aria-hidden className={styles.position}>
            {position}
          </p>
          <div className={styles.steps}>
            <button
              aria-label={tp('previous')}
              className={styles.step}
              onClick={() => step(-1)}
              type="button"
            >
              <ChevronUp aria-hidden size={16} strokeWidth={1.75} />
            </button>
            <button
              aria-label={tp('next')}
              className={styles.step}
              onClick={() => step(1)}
              type="button"
            >
              <ChevronDown aria-hidden size={16} strokeWidth={1.75} />
            </button>
          </div>
        </div>
      </div>

      <div className={styles.stage}>
        <div className={styles.wheel}>
          <WheelCarousel
            activeIndex={index}
            announce={(item, i, n) => t('announce', { name: item.label, n: i + 1, total: n })}
            appear={false}
            contentWidth={820}
            dir={locale === 'ar' ? 'rtl' : 'ltr'}
            gap={24}
            items={people.map((p) => ({
              label: p.name,
              image: p.photo?.url,
              imageFocalPoint: p.photo,
              fallbackSeed: personAvatarSeed(p.id),
              imageAlt: p.photo?.alt || p.name,
            }))}
            label={t('wheel')}
            markerSize={8}
            onActiveChange={(_, i) => setIndex(i)}
            photoClassName={styles.portrait}
            photoRadius={2}
            photoWidth={32}
            visibleItems={Math.min(7, Math.max(2, Math.floor(total / 2)))}
            {...ARC[wide ? 'wide' : 'narrow']}
          />
        </div>

        <section aria-live="polite" className={styles.dossier}>
          {person.eyebrow ? <p className={styles.eyebrow}>{person.eyebrow}</p> : null}
          <h2 className={`${styles.name} font-sans`} dir="auto">
            <Link className="underline-offset-4 hover:underline" href={profile}>
              {person.name}
            </Link>
          </h2>

          {person.lines.length ? (
            <>
              <h3 className={`${styles.linesHeading} font-sans`}>
                {t('lines', { count: person.lines.length })}
              </h3>
              <ul className={styles.lines} role="list">
                {person.lines.slice(0, LINES_SHOWN).map((line) => (
                  <li className={styles.line} key={line.key}>
                    {line.icon}
                    <span className="min-w-0">
                      <span className={styles.title} dir="auto">
                        {line.href ? (
                          <Link className="underline-offset-4 hover:underline" href={line.href}>
                            {line.title}
                          </Link>
                        ) : (
                          line.title
                        )}
                      </span>
                      {line.sub ? <span className={styles.sub}>{line.sub}</span> : null}
                    </span>
                  </li>
                ))}
              </ul>
              {more > 0 ? (
                <Link className={styles.more} href={profile}>
                  {tp('moreLines', { count: more })}
                  <ChevronRight aria-hidden className="pub-chevron" strokeWidth={1.75} />
                </Link>
              ) : null}
            </>
          ) : null}

          {person.bio ? (
            <p className={`${styles.bio} line-clamp-4`} dir="auto">
              {person.bio}
            </p>
          ) : null}

          <Link className={`pub-button ${styles.cta}`} href={profile}>
            {t('profile')}
            <ChevronRight aria-hidden className="pub-chevron" strokeWidth={1.75} />
          </Link>
        </section>
      </div>
    </>
  )
}
