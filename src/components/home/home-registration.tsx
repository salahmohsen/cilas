import { getFormatter, getTranslations } from 'next-intl/server'

import type { OpenItem } from '@/api/home.api'
import {
  HomeRegistrationList,
  type RegistrationRow,
  type RegistrationTone,
} from '@/components/home/home-registration-list'
import { HomeSection } from '@/components/home/home-sidebar-layout'
import { CAIRO, cairoNoon } from '@/lib/cairo-day'
import { localDigits, numberingSystemOf } from '@/lib/digits'

/** The ink a row's stand-in figure prints in, by course type; programmes are the Bridge's. */
const TONES: Record<string, RegistrationTone> = {
  thematic: 'thematic',
  lab: 'labs',
  short: 'short',
  workshop: 'short',
}

/**
 * What is open for registration, as laravel.com's "Cloud" section: a figure
 * beside a numbered list, the nearest deadline first. The page leaves the
 * section out when nothing is open.
 */
export async function HomeRegistration({ items, locale }: { items: OpenItem[]; locale: string }) {
  if (!items.length) return null
  const [t, tSection, format] = await Promise.all([
    getTranslations('Home'),
    getTranslations('Home.sections.registration'),
    getFormatter(),
  ])
  const day = (iso: string) =>
    format.dateTime(cairoNoon(iso), {
      day: 'numeric',
      month: 'short',
      timeZone: CAIRO,
      numberingSystem: numberingSystemOf(locale),
    })
  const rows = items.map((item, i): RegistrationRow => {
    const kind = item.kind === 'programme' ? t('programme') : (item.type ?? '')
    const closes = item.deadline ? t('closesOn', { date: day(item.deadline) }) : t('noDeadline')
    return {
      key: `${item.kind}-${item.href}`,
      href: item.href,
      title: item.title,
      index: localDigits(String(i + 1).padStart(2, '0'), locale),
      kind,
      detail: [kind, closes].filter(Boolean).join(' · '),
      tone: item.kind === 'programme' ? 'bridge' : (TONES[item.courseType ?? ''] ?? 'bridge'),
      image: item.image,
    }
  })
  return (
    <HomeSection
      action={{ label: tSection('all'), href: '/apply' }}
      id="open"
      lead={tSection('lead')}
      rest={tSection('rest')}
    >
      <HomeRegistrationList rows={rows} />
    </HomeSection>
  )
}
