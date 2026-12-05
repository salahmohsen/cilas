import { fireEvent, render, screen, within } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Calendar } from '@/components/calendar/ui/calendar'
import { useCalendarLabels } from '@/components/calendar/ui/use-calendar-labels'
import type { CalendarItem } from '@/lib/calendar-items'

import ar from '../../../../messages/ar.json'
import en from '../../../../messages/en.json'

const item = (
  id: string,
  title: string,
  blocks: CalendarItem['blocks'],
  extra: Partial<CalendarItem> = {},
) =>
  ({
    id,
    kind: 'session',
    title,
    tone: 'yellow',
    cancelled: false,
    version: 'v1',
    blocks,
    ...extra,
  }) satisfies CalendarItem

const items: CalendarItem[] = [
  item('s3', 'Session 3', [
    { id: 'tue', date: '2026-11-17', start_time: '19:00', end_time: '21:00' },
  ]),
  item('s4', 'Session 4', [
    { id: 'thu', date: '2026-11-19', start_time: '19:00', end_time: '21:00' },
  ]),
  item('s5', 'Session 5', [{ id: 'sat', date: '2026-11-14', start_time: null, end_time: null }], {
    cancelled: true,
  }),
]

function Host({
  marked,
  locale,
  shown = items,
}: {
  marked?: ReadonlySet<string>
  locale: string
  shown?: CalendarItem[]
}) {
  const labels = useCalendarLabels({ kind: () => 'Session', newItem: 'New session' })
  return (
    <Calendar
      items={shown}
      mode="view"
      marked={marked}
      labels={labels}
      locale={locale}
      day="2026-11-17"
      onOpen={vi.fn()}
    />
  )
}

const provided = (node: React.ReactNode, locale = 'en') => (
  <NextIntlClientProvider
    locale={locale}
    messages={locale === 'ar' ? ar : en}
    timeZone="Africa/Cairo"
  >
    {node}
  </NextIntlClientProvider>
)

const view = (marked?: ReadonlySet<string>, locale = 'en') =>
  render(provided(<Host marked={marked} locale={locale} />, locale))

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers({ now: new Date('2026-11-17T10:00:00Z'), toFake: ['Date'] })
})

afterEach(() => vi.useRealTimers())

describe('marked items', () => {
  it('a marked block says "Changed" in its name and on its face; an unmarked one does not', () => {
    view(new Set(['s3']))
    const marked = screen.getByRole('button', {
      name: 'Session 3, Tuesday, November 17, 7 PM to 9 PM, Changed',
    })
    expect(marked).toHaveAttribute('data-marked')
    expect(within(marked).getByText('Changed')).toBeInTheDocument()
    const plain = screen.getByRole('button', {
      name: 'Session 4, Thursday, November 19, 7 PM to 9 PM',
    })
    expect(plain).not.toHaveAttribute('data-marked')
    expect(within(plain).queryByText('Changed')).toBeNull()
  })

  it('a marked all-day block that is also cancelled says both', () => {
    view(new Set(['s5']))
    const pill = screen.getByRole('button', {
      name: 'Session 5, Saturday, November 14, All day, Cancelled and Changed',
    })
    expect(pill).toHaveAttribute('data-marked')
    expect(within(pill).getByText('Changed')).toBeInTheDocument()
  })

  it('the colour key names the mark only when something is marked', () => {
    const panel = () => fireEvent.click(screen.getByRole('button', { name: 'Side panel' }))
    const { unmount } = view(new Set(['s3']))
    panel()
    expect(screen.getByRole('group', { name: 'Colour key' })).toHaveTextContent('Changed')
    unmount()
    view()
    panel()
    expect(screen.getByRole('group', { name: 'Colour key' })).not.toHaveTextContent('Changed')
    expect(document.querySelector('[data-marked]')).toBeNull()
  })

  it('view mode has no edit controls', () => {
    view(new Set(['s3']))
    expect(screen.queryByRole('button', { name: /^Add a block/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
    expect(screen.queryByText(/Draw on an empty slot/)).toBeNull()
    expect(document.querySelector('[data-block-menu]')).toBeNull()
    expect(document.querySelector('[data-span-edge]')).toBeNull()
  })

  it('renders the mark on the server', () => {
    const html = renderToString(provided(<Host marked={new Set(['s3'])} locale="en" />))
    expect(html).toContain('Session 3, Tuesday, November 17, 7 PM to 9 PM, Changed')
    expect(html).toContain('data-marked')
  })

  it('says it in Arabic words in an Arabic page', () => {
    view(new Set(['s3']), 'ar')
    expect(screen.getByRole('button', { name: /^Session 3، .*، تغيّرت$/ })).toHaveAttribute(
      'data-marked',
    )
  })
})

describe('items that wait for review', () => {
  const waiting = items.map((entry) =>
    entry.id === 's3'
      ? { ...entry, pending: 'change' as const }
      : entry.id === 's4'
        ? { ...entry, pending: 'removal' as const }
        : entry,
  )
  const show = (locale = 'en') => render(provided(<Host shown={waiting} locale={locale} />, locale))

  it('says in its name and on its face whether a change or a removal waits', () => {
    show()
    const change = screen.getByRole('button', {
      name: 'Session 3, Tuesday, November 17, 7 PM to 9 PM, Change waits for review',
    })
    expect(change).toHaveAttribute('data-pending', 'change')
    expect(within(change).getByText('Waiting')).toBeInTheDocument()
    const removal = screen.getByRole('button', {
      name: 'Session 4, Thursday, November 19, 7 PM to 9 PM, Delete waits for review',
    })
    expect(removal).toHaveAttribute('data-pending', 'removal')
    expect(within(removal).getByText('Delete waits')).toBeInTheDocument()
    expect(document.querySelectorAll('[data-pending-mark]')).toHaveLength(2)
  })

  it('names each mark in the colour key', () => {
    show()
    fireEvent.click(screen.getByRole('button', { name: 'Side panel' }))
    const key = screen.getByRole('group', { name: 'Colour key' })
    expect(key).toHaveTextContent('Change waits for review')
    expect(key).toHaveTextContent('Delete waits for review')
  })

  it('says it in Arabic words in an Arabic page', () => {
    show('ar')
    const names = screen
      .getAllByRole('button')
      .map((button) => button.getAttribute('aria-label') ?? '')
    for (const pending of ['change', 'removal'] as const) {
      const word = ar.CalendarUi[pending === 'change' ? 'pendingChange' : 'pendingRemoval']
      expect(names.some((name) => name.endsWith(word))).toBe(true)
    }
  })
})
