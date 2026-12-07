import { render, within } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import { describe, expect, it } from 'vitest'

import { CourseView } from '@/app/(frontend)/[locale]/(site)/study/[slug]/CourseView'
import type { Course, Session } from '@/payload-types'
import ar from '../../../../../../../messages/ar.json'
import en from '../../../../../../../messages/en.json'
import {
  createMemoryRouter,
  NavigationProvider,
} from '../../../../../../../testing/navigation.test-utils'

const course = (over: Partial<Course> = {}) =>
  ({
    id: 1,
    slug: 'a-course',
    title: 'A course',
    course_type: 'THEMATIC',
    createdAt: '',
    updatedAt: '',
    ...over,
  }) as Course
const session = (id: number, over: Partial<Session> = {}) =>
  ({ id, course: 1, createdAt: '', updatedAt: '', ...over }) as Session
const weekly = [1, 2, 3].map((n) =>
  session(n, {
    meetings: [
      {
        date: `2026-03-${String(n * 7 - 4).padStart(2, '0')}`,
        start_time: '19:00',
        end_time: '21:00',
      },
    ],
  }),
)

const facts = (c: Course, sessions: Session[], locale: 'en' | 'ar' = 'en') => {
  const { container } = render(
    <NextIntlClientProvider
      locale={locale}
      messages={locale === 'ar' ? ar : en}
      timeZone="Africa/Cairo"
    >
      <NavigationProvider memory={createMemoryRouter('/en/study/a-course')}>
        <CourseView course={c} sessions={sessions} showAi />
      </NavigationProvider>
    </NextIntlClientProvider>,
  )
  const dl = container.querySelector('dl.pub-course-facts')
  return {
    container,
    rows: [...(dl?.children ?? [])].map(
      (row) => `${row.querySelector('dt')?.textContent}: ${row.querySelector('dd')?.textContent}`,
    ),
  }
}

describe('what the course page says about time', () => {
  it('reads the start, the weekly times and the length from the sessions', () => {
    expect(facts(course(), weekly).rows).toEqual([
      'Starts: Tuesday, Mar 3',
      'Meets: Tuesday, 7 – 9 PM',
      'Length: 3 sessions',
    ])
  })

  it('writes them in Arabic with Arabic digits and weekday', () => {
    const rows = facts(course(), weekly, 'ar').rows
    expect(rows[1]).toContain('الثلاثاء')
    expect(rows[1]).toContain('٧ – ٩ م')
  })

  it('says no weekly times for a course that does not meet every week alike', () => {
    const rows = facts(course(), [
      session(1, { meetings: [{ date: '2026-03-03', start_time: '10:00', end_time: '13:00' }] }),
      session(2, { meetings: [{ date: '2026-03-05', start_time: '15:00', end_time: '17:00' }] }),
    ]).rows
    expect(rows).toEqual(['Starts: Tuesday, Mar 3', 'Length: 2 sessions'])
  })

  it('shows no time and no syllabus for a course with no session', () => {
    const { rows, container } = facts(course(), [])
    expect(rows).toEqual([])
    expect(container.querySelector('p.side-card-muted')).toBeNull()
    expect(within(container).queryByRole('region', { name: en.Course.flow })).toBeNull()
  })
})
