import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { CalendarMeeting } from '@/lib/calendar'
import { LiveRegion } from '@/portal/feedback/announce'
import { SidebarNextCard } from '@/portal/nav/sidebar-next-card'
import type { NeedRow } from '@/portal/needs/sources'

import { messagesOf, renderWithIntl } from '../../../testing/intl.test-utils'
import { CardBoundary } from './card-boundary'
import { GreetingBoundary } from './greeting-boundary'
import { HomeLoading } from './home-loading'
import { LatestCard } from './latest-card'
import { NeedsCard } from './needs-card'
import type { NextGroup } from './next-session'
import { NextSessionCard } from './next-session-card'
import homeStyles from './home.module.css'
import { courseMarkOf } from './reach'
import { SpacePanelsProvider } from './space-panels'
import { SpacesCard } from './spaces-card'
import { unopenedSpacePanels } from '../../../testing/space-panels.test-utils'
import { weekAgenda } from './week'
import { WeekCard } from './week-card'

afterEach(cleanup)

const work = (length: number) =>
  Array.from(
    { length },
    (_, index) =>
      ({
        kind: 'review',
        verbKey: 'needs.review',
        count: 1,
        collection: 'articles',
        href: `/admin/collections/articles/${index + 1}`,
        label: `Article ${index + 1}`,
        owners: [],
      }) satisfies NeedRow,
  )

it('groups Needs you at six rows, and keeps the same total in its heading', () => {
  const { rerender } = renderWithIntl(<NeedsCard result={{ rows: work(5), failed: [] }} />)
  expect(screen.getAllByRole('link')).toHaveLength(5)
  rerender(<NeedsCard result={{ rows: work(6), failed: [] }} />)
  expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Needs you6')
  expect(screen.getByRole('link', { name: /^Review 6 items / })).toHaveAttribute(
    'href',
    '/en/tower/inbox',
  )
})

it('shows no total when a source failed and keeps the rows that loaded', () => {
  renderWithIntl(<NeedsCard result={{ rows: work(1), failed: ['applicants'] }} />)
  expect(screen.getByRole('heading', { name: /^Needs you$/ })).toBeVisible()
  expect(screen.getByText('Some tasks could not load. Reload.')).toBeVisible()
  expect(screen.getByRole('link', { name: 'Review Article 1' })).toBeVisible()
})

it('writes the Cairo wall-clock time with Arabic digits', () => {
  renderWithIntl(
    <NextSessionCard
      group={[
        {
          key: 'study',
          title: 'دراسة',
          sessionTitle: 'اللغة',
          date: '2034-10-05',
          start: '19:30',
          link: { href: '/ar/tower/course/study', opens: 'room' },
        },
      ]}
      reach="own"
      view="student"
      browse={false}
      locale="ar"
    />,
    { locale: 'ar' },
  )
  const time = screen.getByText(/٧:٣٠/u)
  expect(time).toHaveAttribute('datetime', '2034-10-05T16:30:00.000Z')
  expect(time).not.toHaveTextContent(/[0-9]/)
  expect(screen.getByRole('link', { name: /اللغة/ })).toHaveAttribute(
    'href',
    '/ar/tower/course/study',
  )
})

it.each([
  ['student', true, 'Browse spaces', '/en/tower/community'],
  ['student', false, 'See open courses', '/en/study'],
  ['fellow', false, 'Open your courses', '/en/tower/courses'],
  ['admin', false, 'Open the calendar', '/en/tower/calendar'],
] as const)(
  'shows the next-session empty action for %s (can browse a community: %s)',
  (view, browse, label, href) => {
    renderWithIntl(
      <NextSessionCard group={null} reach="own" view={view} browse={browse} locale="en" />,
    )
    expect(screen.getByText('No sessions yet')).toBeVisible()
    expect(screen.getByRole('link', { name: label })).toHaveAttribute('href', href)
    if (!browse) expect(screen.queryByRole('link', { name: 'Browse spaces' })).toBeNull()
  },
)

it('shows a session with no page to open as text, not a link', () => {
  renderWithIntl(
    <NextSessionCard
      group={[{ key: 'one', title: 'Studio', date: '2034-10-05', link: null }]}
      reach="own"
      view="student"
      browse={false}
      locale="en"
    />,
  )
  expect(screen.getByText('Studio')).toBeVisible()
  expect(screen.queryByRole('link')).toBeNull()
})

const studio = {
  id: 1,
  label: 'Studio',
  cover: null,
  href: '/en/tower/community/1',
  unread: 12,
  archived: false,
  kind: 'community',
  lastActivity: null,
  menu: { moderator: false, coursePage: null, studyPath: null },
} as const

it('uses the capped unread number and speaks it as part of the space name', () => {
  renderWithIntl(
    <SpacePanelsProvider actions={unopenedSpacePanels}>
      <SpacesCard spaces={[studio]} student locale="en" />
    </SpacePanelsProvider>,
  )
  expect(screen.getByText('9+')).toBeVisible()
  expect(
    screen.getByRole('link', {
      name: 'Studio, more than 9 unread posts No posts yet Community',
    }),
  ).toBeVisible()
  expect(screen.getByRole('region', { name: 'All your spaces' })).toHaveAttribute('tabindex', '0')
})

it('leaves an empty slot when a space cover fails to load', () => {
  const { container } = renderWithIntl(
    <SpacePanelsProvider actions={unopenedSpacePanels}>
      <SpacesCard spaces={[{ ...studio, cover: '/assets/images/gone.jpg' }]} student locale="en" />
    </SpacePanelsProvider>,
  )
  fireEvent.error(container.querySelector('img')!)
  expect(container.querySelector('img')).toBeNull()
})

it('announces the loading Home in the region the shell mounted first', async () => {
  renderWithIntl(<LiveRegion />)
  const region = screen.getByRole('status')
  expect(region).toBeEmptyDOMElement()
  renderWithIntl(<HomeLoading />)
  expect(screen.getAllByRole('status')).toEqual([region])
  await waitFor(() => expect(region).toHaveTextContent('Loading Home'))
})

it('offers Retry for a failed card and leaves the other cards visible', () => {
  const FailedCard = () => {
    throw new Error('test card failure')
  }
  renderWithIntl(
    <>
      <CardBoundary slot="next">
        <FailedCard />
      </CardBoundary>
      <CardBoundary slot="latest">
        <p>{messagesOf.en.Portal.latest.empty}</p>
      </CardBoundary>
    </>,
  )
  expect(screen.getByRole('alert')).toHaveTextContent('This could not load.')
  expect(screen.getByRole('button', { name: 'Retry' })).toBeVisible()
  expect(screen.getByText(messagesOf.en.Portal.latest.empty)).toBeVisible()
})

it('keeps the greeting and the cards when its read fails', () => {
  const FailedGreeting = () => {
    throw new Error('test greeting failure')
  }
  renderWithIntl(
    <>
      <GreetingBoundary>
        <FailedGreeting />
      </GreetingBoundary>
      <CardBoundary slot="latest">
        <p>{messagesOf.en.Portal.latest.empty}</p>
      </CardBoundary>
    </>,
  )
  expect(screen.getByRole('heading', { level: 1, name: 'Hello.' })).toBeVisible()
  expect(screen.getByText(messagesOf.en.Portal.latest.empty)).toBeVisible()
})

describe.each([
  { locale: 'en', words: messagesOf.en.Portal },
  { locale: 'ar', words: messagesOf.ar.Portal },
] as const)('Home cards with nothing to show ($locale)', ({ locale, words }) => {
  const render = (card: React.ReactNode) => renderWithIntl(card, { locale })

  it('says in one line that nothing needs the reader', () => {
    render(<NeedsCard result={{ rows: [], failed: [] }} />)
    expect(screen.getByText(words.needs.empty)).toBeVisible()
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('shows Latest empty in one line, with Open Inbox in its heading row', () => {
    render(<LatestCard rows={[]} />)
    expect(screen.getByText(words.home.latestEmpty)).toBeVisible()
    expect(screen.getAllByRole('link')).toHaveLength(1)
    expect(screen.getByRole('link', { name: words.home.openInbox })).toBeVisible()
  })

  it('shows an empty week in one line, with Calendar as the next step', () => {
    render(
      <WeekCard
        week={weekAgenda([], [], '2034-10-11')}
        today="2034-10-11"
        markOf={courseMarkOf({ reach: 'own', ownCourseIds: [] })}
        rooms={null}
        locale={locale}
      />,
    )
    expect(screen.getByText(words.home.week.emptyWeek)).toBeVisible()
    expect(screen.getByRole('link', { name: words.nav.calendar })).toBeVisible()
  })

  it.each([
    ['own', 'nextSession'],
    ['cilas', 'nextInCilas'],
  ] as const)('titles the Next session tile for a %s reach', (reach, key) => {
    render(
      <NextSessionCard group={null} reach={reach} view="admin" browse={false} locale={locale} />,
    )
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(words.home[key])
  })

  it.each([
    ['no session', null],
    [
      'a session with no cover',
      [{ key: 'one', title: 'Studio', date: '2034-10-05', link: null }] satisfies NextGroup,
    ],
  ])('puts the Bridge picture behind %s', (_name, group) => {
    const { container } = render(
      <NextSessionCard group={group} reach="own" view="student" browse={false} locale={locale} />,
    )
    expect(container.querySelector('img')!.getAttribute('src')).toContain(
      encodeURIComponent('/assets/images/bridge-studio-drawing.webp'),
    )
  })
})

describe.each([
  { locale: 'en', words: messagesOf.en.Portal, digit: (n: number) => String(n) },
  { locale: 'ar', words: messagesOf.ar.Portal, digit: (n: number) => '٠١٢٣٤٥٦٧٨٩'[n]! },
] as const)('sessions at the same time ($locale)', ({ locale, words, digit }) => {
  const cover = { url: '/media/studio.webp', alt: '' }
  const at = (key: string, start = '19:00') => ({
    key,
    title: `${key} course`,
    sessionTitle: key,
    date: '2034-10-05',
    start,
    cover,
    link: { href: `/${locale}/tower/course/${key}`, opens: 'room' as const },
  })
  const tile = (group: NextGroup) =>
    renderWithIntl(
      <NextSessionCard group={group} reach="own" view="student" browse={false} locale={locale} />,
      { locale },
    ).container
  const links = () => screen.queryAllByRole('link').map((link) => link.getAttribute('href'))
  const times = (container: HTMLElement) =>
    [...container.querySelectorAll('time[datetime*="T"]')].map((time) =>
      time.getAttribute('datetime'),
    )
  const coverOf = (container: HTMLElement) =>
    decodeURIComponent(container.querySelector('img')!.getAttribute('src')!)

  const imagesOf = (container: HTMLElement) =>
    [...container.querySelectorAll('img')].map((img) =>
      decodeURIComponent(img.getAttribute('src')!),
    )

  it('gives one session the whole tile, over its own cover', () => {
    const container = tile([at('studio')])
    expect(container.querySelector('[data-parts]')).toHaveAttribute('data-parts', '1')
    expect(links()).toEqual([`/${locale}/tower/course/studio`])
    expect(coverOf(container)).toContain(cover.url)
  })

  it('draws two as two parts, each its own link, cover and time, with the chip once', () => {
    const container = tile([
      at('studio'),
      { ...at('archive'), cover: { url: '/media/b.webp', alt: '' } },
    ])
    expect(container.querySelector('[data-parts]')).toHaveAttribute('data-parts', '2')
    expect(links()).toEqual([`/${locale}/tower/course/studio`, `/${locale}/tower/course/archive`])
    const [first, second] = imagesOf(container)
    expect(first).toContain('/media/studio.webp')
    expect(second).toContain('/media/b.webp')
    expect(times(container)).toEqual(['2034-10-05T16:00:00.000Z', '2034-10-05T16:00:00.000Z'])
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(1)
    expect(screen.queryByRole('list')).toBeNull()
  })

  it('puts the Bridge picture behind a part whose session has no cover', () => {
    const container = tile([at('studio'), { ...at('archive'), cover: undefined }])
    expect(imagesOf(container)[1]).toContain('/assets/images/bridge-studio-drawing.webp')
  })

  it('draws only the sessions that start with the first one as parts', () => {
    const container = tile([at('studio'), at('archive', '19:30')])
    expect(container.querySelector('[data-parts]')).toHaveAttribute('data-parts', '1')
    expect(times(container)).toEqual(['2034-10-05T16:00:00.000Z'])
  })

  it('sends an overlapping session that starts later to the day link, not a part', () => {
    const container = tile([at('studio'), at('archive'), at('weaving', '19:30')])
    expect(container.querySelector('[data-parts]')).toHaveAttribute('data-parts', '2')
    expect(times(container)).toEqual(['2034-10-05T16:00:00.000Z', '2034-10-05T16:00:00.000Z'])
    expect(links()).toEqual([
      `/${locale}/tower/calendar?view=day&date=2034-10-05`,
      `/${locale}/tower/course/studio`,
      `/${locale}/tower/course/archive`,
    ])
  })

  it('shows three parts, then the rest as a link to that day in the Calendar', () => {
    const container = tile([at('a'), at('b'), at('c'), at('d'), at('e')])
    expect(container.querySelector('[data-parts]')).toHaveAttribute('data-parts', '3')
    expect(links()).toHaveLength(4)
    const more = screen.getByRole('link', { name: new RegExp(locale === 'en' ? 'more' : 'أخريان') })
    expect(more).toHaveAttribute('href', `/${locale}/tower/calendar?view=day&date=2034-10-05`)
  })

  it('shows no such link for three', () => {
    tile([at('a'), at('b'), at('c')])
    expect(screen.getAllByRole('link')).toHaveLength(3)
  })

  it.each([0, 2])('counts %i others on the sidebar card, which opens the first', (others) => {
    const [first, ...rest] = [at('studio'), at('archive'), at('weaving')].slice(0, others + 1)
    renderWithIntl(
      <SidebarNextCard
        group={[
          { ...first!, href: first!.link.href, item: 'a', kind: 'course', type: 'lab' },
          ...rest.map((row) => ({
            ...row,
            href: row.link.href,
            item: row.key,
            kind: 'course' as const,
            type: 'lab',
          })),
        ]}
        href={first!.link.href}
        empty="unused"
        locale={locale}
      />,
      { locale },
    )
    const card = screen.getByRole('link')
    expect(card).toHaveAttribute('href', `/${locale}/tower/course/studio`)
    expect(card).toHaveTextContent('studio')
    expect(card).not.toHaveTextContent('archive')
    const line = locale === 'en' ? `+${digit(2)} at the same time` : 'جلستان أخريان في الوقت نفسه'
    expect(card.textContent!.includes(line)).toBe(others === 2)
    expect(card).toHaveTextContent(words.nextSession.next)
  })
})

describe('This week', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2034-10-11T09:00:00Z'))
  })
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  const meeting = (
    kind: CalendarMeeting['kind'],
    key: string,
    date: string,
    extra: Partial<CalendarMeeting> = {},
  ) => ({ key, item: key, kind, title: key, href: null, type: kind, date, ...extra }) as const

  const own = [
    meeting('course', 'Studio', '2034-10-11', {
      type: 'thematic',
      courseId: 7,
      session: 3,
      sessionTitle: 'Listening',
      start: '19:00',
      place: 'In person · Darb 1718',
      href: '/study/courses/studio',
    }),
    meeting('course', 'Archive', '2034-10-11', {
      type: 'short',
      courseId: 8,
      session: 2,
      start: '20:00',
      href: '/study/courses/archive',
    }),
    meeting('course', 'Draft', '2034-10-08', { courseId: 9, session: 1 }),
  ]
  const talks = [meeting('event', 'Open talk', '2034-10-12', { href: '/events/open-talk' })]
  const rooms = {
    courses: [{ space: { course: 7 }, href: '/en/tower/course/studio' }],
  } as unknown as Parameters<typeof WeekCard>[0]['rooms']

  const card = (
    today = '2034-10-11',
    meetings: readonly CalendarMeeting[] = own,
    events: readonly CalendarMeeting[] = talks,
    locale: 'en' | 'ar' = 'en',
    scope: Parameters<typeof courseMarkOf>[0] = { reach: 'own', ownCourseIds: [7, 8, 9] },
  ) => (
    <WeekCard
      week={weekAgenda(meetings, events, today)}
      today={today}
      markOf={courseMarkOf(scope)}
      rooms={rooms}
      locale={locale}
    />
  )

  const section = () => screen.getByRole('region', { name: 'This week' })
  const dayButtons = () =>
    within(within(section()).getByRole('group', { name: 'This week' })).getAllByRole('button')
  const pressedDay = () =>
    dayButtons().filter((button) => button.getAttribute('aria-pressed') === 'true')
  const currentDay = () => dayButtons().filter((button) => button.hasAttribute('aria-current'))
  const press = (name: RegExp) => fireEvent.click(within(section()).getByRole('button', { name }))
  const rows = () =>
    within(section())
      .queryAllByRole('listitem')
      .map((row) => within(row).getByRole('link'))
  const wake = (instant: string) => {
    vi.setSystemTime(new Date(instant))
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
  }

  it('This week shows seven day buttons from Saturday, with today pressed and current', () => {
    renderWithIntl(card())
    expect(dayButtons().map((button) => button.textContent?.slice(0, 3))).toEqual([
      'Sat',
      'Sun',
      'Mon',
      'Tue',
      'Wed',
      'Thu',
      'Fri',
    ])
    expect(pressedDay()).toEqual([dayButtons()[4]])
    expect(currentDay()).toEqual([dayButtons()[4]])
    expect(dayButtons()[4]).toHaveAttribute('aria-current', 'date')
    expect(within(section()).getByRole('link', { name: 'Calendar' })).toHaveAttribute(
      'href',
      '/en/tower/calendar',
    )
  })

  it('a day button’s name is its visible day and its count', () => {
    renderWithIntl(card())
    expect(dayButtons()[0]).toHaveAccessibleName('Sat 7, no sessions or events')
    expect(dayButtons()[1]).toHaveAccessibleName('Sun 8, 1 session or event')
    expect(dayButtons()[4]).toHaveAccessibleName('Wed 11, 2 sessions or events')
  })

  it('choosing a day moves aria-pressed and shows only that day’s rows', () => {
    renderWithIntl(card())
    expect(rows().map((row) => row.getAttribute('href'))).toEqual([
      '/en/tower/course/studio',
      '/en/study/courses/archive',
    ])
    expect(rows()[0]).toHaveTextContent(/7:00.PM Listening Studio In person · Darb 1718/)
    expect(rows()[1]).toHaveTextContent(/8:00.PM Session 2 Archive/)
    press(/^Thu 12,/)
    expect(pressedDay()).toEqual([dayButtons()[5]])
    expect(currentDay()).toEqual([dayButtons()[4]])
    expect(rows()).toHaveLength(1)
    expect(rows()[0]).toHaveTextContent('Open talk')
    expect(within(section()).getByRole('list')).toHaveAccessibleName('Thursday, October 12')
  })

  it('choosing the pressed day keeps it', () => {
    renderWithIntl(card())
    press(/^Wed 11,/)
    expect(pressedDay()).toEqual([dayButtons()[4]])
  })

  it('a change of day is read once in the shell’s region', async () => {
    renderWithIntl(<LiveRegion />)
    const region = screen.getByRole('status')
    renderWithIntl(card())
    press(/^Wed 11,/)
    press(/^Thu 12,/)
    await waitFor(() =>
      expect(region).toHaveTextContent('Thursday, October 12, 1 session or event'),
    )
    expect(screen.getAllByRole('status')).toEqual([region])
    region.textContent = ''
    press(/^Thu 12,/)
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    expect(region).toBeEmptyDOMElement()
  })

  it('marks no row on a reader’s own Home', () => {
    renderWithIntl(card())
    expect(section().querySelector('[data-edge]')).toBeNull()
    expect(within(section()).queryByText('Your courses')).toBeNull()
  })

  it.each([
    ['en', 'Your courses', 'Other courses'],
    ['ar', messagesOf.ar.Portal.calendar.yourCourses, messagesOf.ar.Portal.calendar.otherCourses],
  ] as const)(
    'gives CILAS-wide rows the calendar’s look for your and other courses (%s)',
    (locale, yours, others) => {
      renderWithIntl(
        card('2034-10-11', own, talks, locale, { reach: 'cilas', ownCourseIds: [7] }),
        {
          locale,
        },
      )
      const copies = [...document.querySelectorAll('[data-week] li a > span')]
      expect(copies.map((copy) => copy.getAttribute('data-edge'))).toEqual(['solid', null])
      expect(copies.map((copy) => copy.getAttribute('data-tone'))).toEqual(['vermilion', 'cobalt'])
      expect((copies[0] as HTMLElement).style.getPropertyValue('--course-ink')).toBe(
        'var(--calendar-vermilion)',
      )
      expect(copies[0]).toHaveTextContent(yours)
      expect(copies[1]).toHaveTextContent(others)
    },
  )

  it('a day with nothing says so', () => {
    renderWithIntl(card())
    press(/^Sat 7,/)
    expect(within(section()).getByText('No sessions or events on this day.')).toBeVisible()
    expect(within(section()).queryByRole('list')).toBeNull()
  })

  it('an empty week says so on every day', () => {
    renderWithIntl(card('2034-10-11', [], []))
    for (const index of [0, 1, 2, 3, 4, 5, 6]) {
      fireEvent.click(dayButtons()[index]!)
      expect(within(section()).getByText('No sessions or events this week.')).toBeVisible()
    }
  })

  it('a row with no start says All day', () => {
    renderWithIntl(card())
    press(/^Thu 12,/)
    expect(rows()[0]!.querySelector('time')).toHaveTextContent('All day')
    expect(rows()[0]!.querySelector('time')).toHaveAttribute('datetime', '2034-10-12')
  })

  it('a day with five meetings shows three dots and counts five', () => {
    const five = [1, 2, 3, 4, 5].map((n) => meeting('event', `Talk ${n}`, '2034-10-11'))
    renderWithIntl(card('2034-10-11', [], five))
    expect(dayButtons()[4]).toHaveAccessibleName('Wed 11, 5 sessions or events')
    const dots = dayButtons()[4]!.querySelector('[data-week-count]')!
    expect(dots).toHaveAttribute('data-week-count', '5')
    expect(dots.children).toHaveLength(3)
    expect(dayButtons()[0]!.querySelector('[data-week-count]')!.children).toHaveLength(0)
  })

  it('a row opens the room, else the public page, else the Calendar day', () => {
    renderWithIntl(card())
    const hrefs = () => rows().map((row) => row.getAttribute('href'))
    expect(hrefs()).toEqual(['/en/tower/course/studio', '/en/study/courses/archive'])
    press(/^Sun 8,/)
    expect(hrefs()).toEqual(['/en/tower/calendar?view=day&date=2034-10-08'])
  })

  it('an event never takes a course room’s link', () => {
    const talk = meeting('event', 'Public talk', '2034-10-11', { href: '/events/public-talk' })
    renderWithIntl(card('2034-10-11', [], [talk]))
    expect(rows().map((row) => row.getAttribute('href'))).toEqual(['/en/events/public-talk'])
  })

  it('in Arabic the numbers and times use Arabic digits', () => {
    renderWithIntl(card('2034-10-11', own, talks, 'ar'), { locale: 'ar' })
    const region = screen.getByRole('region', { name: 'هذا الأسبوع' })
    expect(within(region).getByRole('button', { name: 'أربعاء ١١، موعدان' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    for (const time of region.querySelectorAll('li time')) {
      expect(time).toHaveTextContent(/[٠-٩]/u)
      expect(time).not.toHaveTextContent(/[0-9]/)
    }
    for (const button of within(region).getAllByRole('button'))
      expect(button).not.toHaveTextContent(/[0-9]/)
    expect(within(region).getByText('الجلسة ٢')).toBeVisible()
  })

  it('a chosen date that left the week falls back to today', () => {
    const { rerender } = renderWithIntl(card())
    press(/^Thu 12,/)
    rerender(card('2034-10-18'))
    expect(pressedDay()).toEqual([dayButtons()[4]])
    expect(dayButtons()[4]).toHaveAccessibleName(/^Wed 18,/)
  })

  it('with no choice, the pressed day follows today after midnight', () => {
    renderWithIntl(card())
    wake('2034-10-11T22:30:00Z')
    expect(pressedDay()).toEqual([dayButtons()[5]])
    expect(currentDay()).toEqual([dayButtons()[5]])
  })

  it('a chosen day stays pressed after midnight', () => {
    renderWithIntl(card())
    press(/^Sun 8,/)
    wake('2034-10-11T22:30:00Z')
    expect(pressedDay()).toEqual([dayButtons()[1]])
    expect(currentDay()).toEqual([dayButtons()[5]])
  })

  it('keeps a day pressed without marking it as today after the week ends', () => {
    renderWithIntl(card())
    wake('2034-10-14T09:00:00Z')
    expect(pressedDay()).toEqual([dayButtons()[4]])
    expect(currentDay()).toEqual([])
  })
})

describe.each(['en', 'ar'] as const)('the empty Home cards (%s)', (locale) => {
  const words = messagesOf[locale].Portal

  const expectOneLine = (sentence: string) => {
    const row = screen.getByText(sentence).parentElement!
    expect(row.className).toBe(homeStyles.emptyRow)
    expect(row.querySelector('svg')).toHaveAttribute('width', '16')
    expect(row.closest('section')!.querySelector('[role="heading"][aria-level="3"], h3')).toBeNull()
  }

  it('shows Needs you’s empty state as one line', () => {
    renderWithIntl(<NeedsCard result={{ rows: [], failed: [] }} />, { locale })
    expectOneLine(words.needs.empty)
  })

  it('shows Latest’s empty state as one line', () => {
    renderWithIntl(<LatestCard rows={[]} />, { locale })
    expectOneLine(words.home.latestEmpty)
  })
})
