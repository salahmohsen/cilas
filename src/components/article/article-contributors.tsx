'use client'

import Image from 'next/image'
import { useLocale, useTranslations } from 'next-intl'
import { useState, type CSSProperties } from 'react'

import { AvatarFallback } from '@/components/arc/lib/avatar-fallback'
import { Link } from '@/i18n/navigation'
import { personAvatarSeed } from '@/lib/avatar'
import { localDigits } from '@/lib/digits'
import { listSeparator } from '@/lib/locale-format'
import { textDirection } from '@/lib/text-direction'

/** One person and what they did, as the rail shows them. */
export type Credit = {
  id: number
  name: string
  href: string
  role: string
  photo?: { src: string; style?: CSSProperties }
}

/** Up to this many people, everyone gets a row with a portrait. */
const ROWS = 4
/** How many names a role's line shows before "+ n more". */
const NAMES = 3

/**
 * Who made the article, on its rail. A few people are rows with a portrait,
 * as "Taught by" on a course; more are grouped by role: the first role (the
 * writers) keeps its rows, every other role is a line of names, three shown
 * and the rest behind "+ n more", so the rail fits the screen.
 */
export function ArticleContributors({ credits }: { credits: Credit[] }) {
  if (credits.length <= ROWS) return <CreditRows credits={credits} showRole />
  const groups = new Map<string, Credit[]>()
  for (const c of credits) groups.set(c.role, [...(groups.get(c.role) ?? []), c])
  const [[firstRole, first], ...rest] = [...groups]
  return (
    <>
      <p className="pub-article-credit-role">{firstRole}</p>
      <CreditRows credits={first!} />
      {rest.map(([role, people]) => (
        <RoleLine key={role} people={people} role={role} />
      ))}
    </>
  )
}

function CreditRows({ credits, showRole = false }: { credits: Credit[]; showRole?: boolean }) {
  return (
    <ul className="grid gap-4" role="list">
      {credits.map((c) => (
        <li className="pub-course-person" key={`${c.id}-${c.role}`}>
          <span aria-hidden className="pub-course-avatar">
            {c.photo ? (
              <Image
                alt=""
                height={40}
                sizes="40px"
                src={c.photo.src}
                style={c.photo.style}
                width={40}
              />
            ) : (
              <AvatarFallback seed={personAvatarSeed(c.id)} />
            )}
          </span>
          <span className="min-w-0">
            <Link className="pub-course-person-name" href={c.href}>
              <span className="hover-underline" dir={textDirection(c.name)}>
                {c.name}
              </span>
            </Link>
            {showRole ? <span className="pub-course-person-role">{c.role}</span> : null}
          </span>
        </li>
      ))}
    </ul>
  )
}

/** "Translation · 10", then three names and "+ 7 more", which opens the rest. */
function RoleLine({ role, people }: { role: string; people: Credit[] }) {
  const t = useTranslations('Article')
  const locale = useLocale()
  const [open, setOpen] = useState(false)
  const shown = open ? people : people.slice(0, NAMES)
  const hidden = people.length - NAMES
  return (
    <div className="pub-article-credit">
      <p className="pub-article-credit-role">
        {role} <span aria-hidden>·</span>{' '}
        <span className="tabular-nums">{localDigits(people.length, locale)}</span>
      </p>
      <p className="pub-article-credit-names">
        {shown.map((c, i) => (
          <span key={c.id}>
            {i > 0 ? listSeparator(locale) : null}
            <Link href={c.href}>
              <bdi className="hover-underline">{c.name}</bdi>
            </Link>
          </span>
        ))}
        {hidden > 0 ? (
          <button
            aria-expanded={open}
            className="pub-article-toggle"
            onClick={() => setOpen((o) => !o)}
            type="button"
          >
            {open ? t('showLess') : t('moreContributors', { count: hidden })}
          </button>
        ) : null}
      </p>
    </div>
  )
}
