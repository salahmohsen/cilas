import { cleanup, fireEvent, renderHook, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { Locale } from '@/i18n/routing'

import { IntlProvider, renderWithIntl } from '../../../testing/intl.test-utils'
import { HistoryList } from './history-list'
import type { ChangeEvent, ItemThread, Viewer } from './types'
import { useEventText } from './use-event-text'

afterEach(cleanup)

const NOW = '2026-11-04T10:00:00.000Z'
const viewer: Viewer = { id: '1', name: 'Nadia', side: 'owner' }

const change = (id: string, at: string, version?: number) =>
  ({
    id,
    kind: 'change',
    at,
    actor: viewer,
    source: version === undefined ? 'dashboard-edit' : 'owner-send',
    version,
    parts: [{ op: 'title', lang: 'en', from: 'a', to: 'b' }],
  }) satisfies ChangeEvent

const show = (events: ChangeEvent[], locale: Locale = 'en') => {
  const onJump = vi.fn()
  const { result } = renderHook(() => useEventText(viewer, NOW), {
    wrapper: ({ children }) => <IntlProvider locale={locale}>{children}</IntlProvider>,
  })
  renderWithIntl(
    <HistoryList
      thread={{ events } as unknown as ItemThread}
      text={result.current}
      now={NOW}
      onJump={onJump}
    />,
    { locale },
  )
  return onJump
}

const EVENTS = [
  change('first', '2026-11-01T09:00:00.000Z', 1),
  change('yesterday', '2026-11-03T09:05:00.000Z', 2),
  change('today', '2026-11-03T22:30:00.000Z'),
]

const times = () => screen.getAllByRole('button').map((row) => row.querySelector('time')!)

describe('the History list', () => {
  it('groups by the Cairo day (22:30 UTC is 00:30 the next day), newest first, with a time today and a short date before', () => {
    show(EVENTS)
    expect(screen.getAllByRole('heading').map((heading) => heading.textContent)).toEqual([
      'Today',
      'Yesterday',
      'Earlier',
    ])
    expect(
      within(screen.getByRole('list', { name: 'Today' })).getByRole('button'),
    ).toHaveTextContent('00:30')
    expect(times().map((time) => time.textContent)).toEqual(['00:30', 'Nov 3', 'Nov 1'])
    for (const time of times()) expect(time.title).toMatch(/2026/)
  })

  it('writes the times and dates in Arabic digits', () => {
    show(EVENTS, 'ar')
    expect(screen.getAllByRole('heading').map((heading) => heading.textContent)).toEqual([
      'اليوم',
      'أمس',
      'أقدم',
    ])
    expect(times().map((time) => time.textContent)).toEqual(['٠٠:٣٠', '٣ نوفمبر', '١ نوفمبر'])
    for (const time of times()) expect(time.title).not.toMatch(/[0-9]/)
  })

  it('names a row by its sentence and full time, and a press jumps to the event', () => {
    const onJump = show(EVENTS)
    const row = screen.getByRole('button', { name: /sent version 2, Nov 3, 2026/ })
    expect(row).not.toHaveAttribute('aria-expanded')
    fireEvent.click(row)
    expect(onJump).toHaveBeenCalledExactlyOnceWith('yesterday')
  })

  it('says so when there is nothing yet', () => {
    show([])
    expect(screen.getByText('No versions or edits yet.')).toBeInTheDocument()
    expect(screen.queryByRole('button')).toBeNull()
  })
})

describe('the dates of the thread', () => {
  const textIn = (locale: Locale) =>
    renderHook(() => useEventText(viewer, NOW), {
      wrapper: ({ children }) => <IntlProvider locale={locale}>{children}</IntlProvider>,
    }).result.current
  const AT = '2026-11-01T09:00:00.000Z'

  it.each([
    ['ar', /^[^0-9]*$/, /[٠-٩]/],
    ['en', /^[^٠-٩]*$/, /[0-9]/],
  ] as const)('in %s use the digits of the language', (locale, none, some) => {
    const text = textIn(locale)
    for (const written of [text.day(AT), text.fullTime(AT), text.ago(AT), text.shortAge(AT)]) {
      expect(written).toMatch(none)
      expect(written).toMatch(some)
    }
  })
})
