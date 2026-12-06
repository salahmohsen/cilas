import { cleanup, render, waitFor } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { page } from 'vitest/browser'

import '../../../app/(frontend)/styles.css'
import '../../arc/foundation.css'
import { Calendar } from '@/components/calendar/ui/calendar'
import type { CalendarView } from '@/components/calendar/ui/calendar-views'
import { useCalendarLabels } from '@/components/calendar/ui/use-calendar-labels'
import type { CalendarItem, CalendarPending } from '@/lib/calendar-items'

import ar from '../../../../messages/ar.json'
import en from '../../../../messages/en.json'

const waits = (
  id: string,
  date: string,
  start: string | null,
  end: string | null,
  pending: CalendarPending,
) =>
  ({
    id,
    kind: 'session',
    title: 'Closing session: what we could not translate',
    tone: 'yellow',
    cancelled: false,
    version: 'v1',
    blocks: [{ id, date, start_time: start, end_time: end }],
    pending,
  }) satisfies CalendarItem

const items = [
  waits('long', '2026-11-14', '13:00', '15:00', 'change'),
  waits('hour', '2026-11-15', '13:00', '14:00', 'removal'),
  waits('half', '2026-11-16', '13:00', '13:30', 'change'),
  waits('quarter', '2026-11-17', '13:00', '13:15', 'removal'),
  waits('one', '2026-11-18', '13:00', '15:00', 'change'),
  waits('two', '2026-11-18', '13:00', '15:00', 'removal'),
  waits('three', '2026-11-18', '13:00', '15:00', 'change'),
  waits('day', '2026-11-19', null, null, 'removal'),
]

function Host({ locale, view }: { locale: string; view: CalendarView }) {
  const labels = useCalendarLabels({ kind: () => 'Session', newItem: 'New session' })
  return (
    <Calendar
      items={items}
      mode="view"
      labels={labels}
      locale={locale}
      day="2026-11-17"
      view={view}
      onOpen={vi.fn()}
    />
  )
}

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers({ now: new Date('2026-11-17T10:00:00Z'), toFake: ['Date'] })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  document.documentElement.removeAttribute('dir')
  document.documentElement.style.fontSize = ''
})

const spills = () =>
  [...document.querySelectorAll('[data-pending-mark]')].flatMap((mark) => {
    const item = mark.closest('[data-pending]')!.getBoundingClientRect()
    return [...mark.querySelectorAll('svg, span')]
      .map((part) => part.getBoundingClientRect())
      .filter((part) => part.width > 0)
      .filter(
        (part) =>
          part.top < item.top - 0.5 ||
          part.bottom > item.bottom + 0.5 ||
          part.left < item.left - 0.5 ||
          part.right > item.right + 0.5,
      )
      .map(
        (part) =>
          `${mark.closest('[data-pending]')!.getAttribute('aria-label')}: ${part.height}px in ${item.height}px`,
      )
  })

const crushed = () =>
  [...document.querySelectorAll('[data-pending]')]
    .filter((item) => item.getBoundingClientRect().height >= 36)
    .flatMap((item) => {
      const title = item.querySelector('[dir="auto"]')
      if (!title) return []
      const line = parseFloat(getComputedStyle(title).lineHeight) || 12
      return title.getBoundingClientRect().height < line - 1
        ? [item.getAttribute('aria-label')]
        : []
    })

describe.each([
  ['en', 1440, 16],
  ['ar', 1440, 16],
  ['en', 390, 16],
  ['ar', 390, 16],
  ['en', 1440, 12],
] as const)('pending marks in %s at %ipx, root font %ipx', (locale, width, root) => {
  it.each(['month', 'week', 'day', 'agenda'] as const)(
    'fit inside their items in %s',
    async (view) => {
      await page.viewport(width, 900)
      document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr'
      document.documentElement.style.fontSize = `${root}px`
      const messages = locale === 'ar' ? ar : en
      render(
        <NextIntlClientProvider locale={locale} messages={messages} timeZone="Africa/Cairo">
          <div dir={locale === 'ar' ? 'rtl' : 'ltr'} lang={locale}>
            <Host locale={locale} view={view} />
          </div>
        </NextIntlClientProvider>,
      )
      await waitFor(() => expect(document.querySelector('[data-pending-mark]')).not.toBeNull())
      await Promise.all(document.getAnimations().map((animation) => animation.finished))
      expect(spills()).toEqual([])
      expect(crushed()).toEqual([])
    },
  )
})
