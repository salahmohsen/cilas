import { render } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import { beforeEach, describe, expect, it } from 'vitest'

import { CourseView } from '@/app/(frontend)/[locale]/(site)/study/[slug]/CourseView'
import type { Course, Person, Session } from '@/payload-types'
import ar from '../../../../../../../messages/ar.json'
import en from '../../../../../../../messages/en.json'
import {
  createMemoryRouter,
  NavigationProvider,
} from '../../../../../../../testing/navigation.test-utils'
import { emulateMedia } from '../../../../../../../testing/media.test-utils'

const rich = (text: string) => ({
  root: {
    type: 'root',
    version: 1,
    direction: null,
    format: '' as const,
    indent: 0,
    children: [
      {
        type: 'paragraph',
        version: 1,
        direction: null,
        format: '',
        indent: 0,
        children: [
          { type: 'text', version: 1, text, format: 0, mode: 'normal', style: '', detail: 0 },
        ],
      },
    ],
  },
})

const person = (id: number, name: string, bio?: string) =>
  ({
    id,
    name,
    slug: `person-${id}`,
    createdAt: '',
    updatedAt: '',
    ...(bio ? { bio: rich(bio) } : {}),
  }) as Person

const material = (type: 'reading' | 'watch', title: string, href?: string) => ({
  type,
  title,
  href,
  note: 'Chapter two',
})

const course = (title: string, text: string) =>
  ({
    id: 1,
    slug: 'a-course',
    title,
    subtitle: 'A subtitle',
    course_type: 'THEMATIC',
    description: rich(`${text} description`),
    content_warning: `${text} warning`,
    facilitator_note: `${text} note.\n\nBring a notebook.`,
    fellows: [person(11, 'First Fellow', `${text} bio`), person(12, 'Second Fellow')],
    bibliography: [
      material('reading', `${text} reading`, 'https://example.test/reading'),
      material('watch', `${text} film`),
    ],
    createdAt: '',
    updatedAt: '',
  }) as unknown as Course

const arabicCourse = {
  ...course('مقرر كامل', 'عربي'),
  subtitle: 'عنوان فرعي',
  description: rich('نص عربي عن المقرر'),
} as Course

const sessions = [1, 2, 3].map(
  (n) =>
    ({
      id: n,
      course: 1,
      title: `Session ${n}`,
      description: `About session ${n}`,
      meetings: [
        {
          date: `2026-03-${String(n * 7 - 4).padStart(2, '0')}`,
          start_time: '19:00',
          end_time: '21:00',
        },
      ],
      bibliography: n === 2 ? [material('reading', 'Session reading')] : [],
      createdAt: '',
      updatedAt: '',
    }) as Session,
)

const fontDependentStickyTop = /style="top: -?\d+(?:\.\d+)?px;"/g

const normalizeSnapshotHtml = (html: string) => {
  const seen = new Map<string, string>()
  return html
    .replace(/(?:_r_[0-9a-z]+_|«r[0-9a-z]+»|:r[0-9a-z]+:)/g, (id) => {
      if (!seen.has(id)) seen.set(id, `[id${seen.size}]`)
      return seen.get(id)!
    })
    .replace(fontDependentStickyTop, 'style="top: [px];"')
}

const page = (locale: 'en' | 'ar', c: Course) => {
  const { container, unmount } = render(
    <NextIntlClientProvider
      locale={locale}
      messages={locale === 'ar' ? ar : en}
      timeZone="Africa/Cairo"
    >
      <NavigationProvider memory={createMemoryRouter(`/${locale}/study/a-course`)}>
        <CourseView course={c} sessions={sessions} showAi />
      </NavigationProvider>
    </NextIntlClientProvider>,
  )
  const html = normalizeSnapshotHtml(container.innerHTML)
  unmount()
  return html
}

describe('the public course page', () => {
  beforeEach(() => emulateMedia({ 'prefers-reduced-motion': 'no-preference' }))

  it('renders the same markup in English and in Arabic', async () => {
    const html = [
      page('en', course('A course with everything', 'English')),
      page('ar', arabicCourse),
    ].join('\n<!-- ======== -->\n')
    await expect(html).toMatchFileSnapshot('./course-view-body.snap.html')
  })

  it('says so when the course text is in the other language than the page', () => {
    const arabicOnEnglishPage = page('en', arabicCourse)
    expect(arabicOnEnglishPage).toContain('Available in العربية only.')

    expect(page('ar', course('A course with everything', 'English'))).toContain(
      'متاح باللغة English فقط.',
    )
    const arabicTextWithEnglishTitles = {
      ...arabicCourse,
      title: 'A Course With A Long English Title',
      subtitle: 'An English subtitle',
    }
    const clearedDescription = {
      ...course('A course with everything', 'English'),
      description: { root: { type: 'root', children: [{ type: 'paragraph', children: [] }] } },
    } as unknown as Course
    expect(page('en', clearedDescription)).not.toContain('Available in')
    expect(page('ar', arabicTextWithEnglishTitles)).not.toContain('متاح باللغة')
    expect(page('en', course('A course with everything', 'English'))).not.toContain('Available in')
  })
})
