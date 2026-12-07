import { render, screen, within } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import { describe, expect, it } from 'vitest'

import type { BridgeYear, ProgrammeCourse } from '@/api/programmes.api'
import { BridgeYearPage } from '@/components/bridge/bridge-year-page'
import type { Cycle, Programme } from '@/payload-types'
import ar from '../../../messages/ar.json'
import en from '../../../messages/en.json'
import { createMemoryRouter, NavigationProvider } from '../../../testing/navigation.test-utils'

const heading = (tag: 'h2' | 'h3', text: string) => ({
  type: 'heading',
  tag,
  version: 1,
  direction: null,
  format: '',
  indent: 0,
  children: [{ type: 'text', version: 1, text, format: 0, mode: 'normal', style: '', detail: 0 }],
})
const overview = {
  root: {
    type: 'root',
    version: 1,
    direction: null,
    format: '' as const,
    indent: 0,
    children: [heading('h3', 'About the programme'), heading('h3', 'Fees')],
  },
}

const cycle = (id: number, season: string, start_year: number) =>
  ({ id, season, start_year, start_date: `${start_year}-01-03` }) as unknown as Cycle

const course = (id: number, title: string, firstDay: string | null = null) =>
  ({
    id,
    slug: `course-${id}`,
    title,
    type: 'CORE',
    image: null,
    firstDay,
    startDate: firstDay ?? '2015-01-03',
    fellows: ['First Fellow', 'Second Fellow'],
  }) satisfies ProgrammeCourse

const year = (programme: Partial<Programme>) =>
  ({
    programme: {
      id: 1,
      title: 'Bridge Programme 2014–2015',
      slug: 'bridge-programme-2014-2015',
      kind: 'bridge',
      schedule_note: 'Unverified year: no cohort page in the archive',
      weekly_hours: 15,
      ...programme,
    } as Programme,
    cover: null,
    semesters: [
      {
        cycle: cycle(10, 'winter', 2015),
        parts: [
          {
            label: 'Core',
            description: null,
            cycle: cycle(10, 'winter', 2015),
            courses: [course(1, 'Reading Plato')],
          },
        ],
      },
      {
        cycle: cycle(11, 'spring', 2015),
        parts: [
          {
            label: 'Thematic',
            description: null,
            cycle: cycle(11, 'spring', 2015),
            courses: [course(2, 'Cities', '2015-03-02'), course(1, 'Reading Plato')],
          },
        ],
      },
    ],
  }) satisfies BridgeYear

const YEARS = [
  { slug: 'bridge-programme-2025-2026', title: 'Bridge Programme 2025–2026' },
  { slug: 'bridge-programme-2019-2020-alexandria', title: 'Alexandria' },
  { slug: 'bridge-programme-2014-2015', title: 'Bridge Programme 2014–2015' },
]

const page = (locale: 'en' | 'ar', props: Partial<Parameters<typeof BridgeYearPage>[0]> = {}) =>
  render(
    <NextIntlClientProvider
      locale={locale}
      messages={locale === 'ar' ? ar : en}
      timeZone="Africa/Cairo"
    >
      <NavigationProvider memory={createMemoryRouter(`/${locale}/study/bridge/2014-2015`)}>
        <BridgeYearPage
          current={false}
          overview={<div className="article-prose">Overview text</div>}
          requirements={<p>High school completed.</p>}
          year={year({ overview: overview as Programme['overview'] })}
          years={YEARS}
          {...props}
        />
      </NavigationProvider>
    </NextIntlClientProvider>,
  )

describe('a Bridge year page', () => {
  it('renders a past year as a record in the course page anatomy', () => {
    const { container, unmount } = page('en')

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Bridge Programme 2014–2015')
    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumb' })
    expect(crumbs.textContent).toBe('Courses/Bridge Programme/2014–2015')
    expect(container.querySelector('.pub-course-status')?.textContent).toBe(
      'This year has ended. Its page stays as a record.',
    )
    expect(container.textContent).not.toMatch(/unverified/i)
    expect(container.querySelectorAll('.pub-course-facts')).toHaveLength(1)
    expect(container.querySelector('.pub-course-facts')?.textContent).toBe(
      'Commitment15 hours a week',
    )
    const tabs = within(screen.getByRole('navigation', { name: 'All years' })).getAllByRole('link')
    expect(tabs.map((a) => a.textContent)).toEqual([
      '2025–2026',
      '2019–2020Alexandria',
      '2014–2015',
    ])
    expect(tabs[0]!.getAttribute('href')).toBe('/en/study/bridge')
    expect(tabs[2]!.getAttribute('aria-current')).toBe('page')
    const semesters = container.querySelectorAll('#bridge-courses .pub-person-section')
    expect([...semesters].map((s) => s.querySelector('h3')?.textContent)).toEqual([
      'Winter 2015',
      'Spring 2015',
    ])
    expect(semesters[1]!.querySelectorAll('.pub-reveal-row')).toHaveLength(1)
    expect(semesters[1]!.querySelector('time')?.getAttribute('dateTime')).toBe('2015-03-02')
    expect(semesters[0]!.querySelector('time')).toBeNull()
    expect(container.textContent).not.toContain('Jan 3, 2015')
    const rail = container.querySelector('aside.pub-course-rail')!
    expect(
      [...rail.querySelectorAll('.pub-course-toc a')].map((a) => a.getAttribute('href')),
    ).toEqual(['#section-1', '#section-2', '#bridge-courses'])
    expect(within(rail as HTMLElement).getByRole('heading', { name: 'Who can apply' })).toBeTruthy()
    expect(within(rail as HTMLElement).getByRole('heading', { name: 'Share' })).toBeTruthy()
    expect(within(rail as HTMLElement).queryByRole('heading', { name: 'Registration' })).toBeNull()

    expect(container.querySelector('.side-card, [class*="side-card"]')).toBeNull()
    unmount()
  })

  it('says how to join the current year while registration is open', () => {
    const { container, unmount } = page('en', {
      current: true,
      year: year({
        registration: {
          method: 'external',
          url: 'https://example.test/apply',
          deadline: '2999-01-15',
        },
      }),
    })
    const header = container.querySelector('header.pub-course-band')!
    expect(header.querySelector('#bridge-apply-header')?.getAttribute('href')).toBe(
      'https://example.test/apply',
    )
    expect(container.querySelector('#bridge-registration')?.textContent).toBe('Registration')
    expect(container.querySelector('#bridge-apply-wide [data-open]')?.textContent).toBe(
      'Registration open',
    )
    expect(screen.getByRole('navigation', { name: 'Breadcrumb' }).textContent).toBe(
      'Courses/Bridge Programme',
    )
    unmount()
  })

  it('holds English requirements in English on the Arabic page, with Arabic digits', () => {
    const { container, unmount } = page('ar', {
      year: year({
        overview: overview as Programme['overview'],
        requirements: overview as Programme['requirements'],
      }),
    })
    const block = container.querySelector('#bridge-requirements-wide + div')!
    expect(block.getAttribute('lang')).toBe('en')
    expect(block.getAttribute('dir')).toBe('ltr')
    expect(container.textContent).toContain('٢٠١٤–٢٠١٥')
    unmount()
  })
})
