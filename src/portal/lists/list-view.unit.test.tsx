import { JSDOM } from 'jsdom'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import type { Locale } from '@/i18n/routing'
import { STATUS_KEYS, nextAction, statusBadge } from '@/lib/review-status'

import { IntlProvider, messagesOf } from '../../../testing/intl.test-utils'
import { serverFormatter, serverTranslator } from '../../../testing/server-intl.test-utils'
import { emptyStateOf, titleKeyOf } from './empty-states'
import type { ListCollection, ListKind } from './groups'
import type { ListViewMode } from './list-params'
import { ListRowBody } from './list-row'
import { failureOf, ListViewBody, resultOrFailed } from './list-view'
import { PortalPageHeader } from './page-header'
import type { ListResult, ListRow } from './rows'

const NOW = new Date('2026-11-22T12:00:00Z')
const ARABIC_DIGIT = /[٠-٩]/
const LATIN_DIGIT = /[0-9]/

const BASE: ListRow = {
  id: 1,
  collection: 'articles',
  key: 'draft',
  group: 'inProgress',
  title: 'A title',
  cover: null,
  updatedAt: '2026-11-20T12:00:00Z',
  waitingSince: null,
  owners: [],
  tier: 'public',
  course: null,
}
const listRow = (overrides: Partial<ListRow> = {}) => ({ ...BASE, ...overrides })

const COURSE = {
  ...BASE,
  collection: 'courses' as const,
  tier: null,
  course: {
    type: 'CORE' as const,
    season: 'spring' as const,
    year: 2026,
    held: 5,
    total: 12,
    waitingApplicants: 0,
  },
}

const lookup = (locale: Locale, key: string) =>
  key
    .split('.')
    .reduce<unknown>(
      (node, part) => (node as Record<string, unknown> | undefined)?.[part],
      messagesOf[locale].Portal,
    )

const doc = (markup: string) => new JSDOM(markup).window.document

const intl = (locale: Locale) => ({
  t: serverTranslator('Portal', locale),
  tStudy: serverTranslator('Study.filters', locale),
  format: serverFormatter(locale),
  locale,
  now: NOW,
})

const renderRow = (
  row: ListRow,
  { viewer = 'owner', locale = 'en' }: { viewer?: 'owner' | 'admin'; locale?: Locale } = {},
) =>
  doc(
    renderToStaticMarkup(
      <ul>
        <ListRowBody row={row} viewer={viewer} {...intl(locale)} />
      </ul>,
    ),
  )

const HREFS = { retry: '/en/x?retry', clearSearch: '/en/x?clear', showAll: '/en/x?all' }

const result = (rows: ListRow[], total = rows.length) => ({
  rows,
  total,
  matched: rows.length,
  hasMore: false,
})

const renderView = (
  shown: Omit<ListResult, 'counts'> | 'failed',
  {
    query = { q: null, narrowed: false },
    locale = 'en',
    view = 'grid',
  }: {
    query?: { q: string | null; narrowed: boolean }
    locale?: Locale
    view?: ListViewMode
  } = {},
) =>
  doc(
    renderToStaticMarkup(
      <ListViewBody
        result={shown === 'failed' ? shown : { ...shown, counts: [] }}
        viewer="owner"
        query={query}
        view={view}
        hrefs={HREFS}
        empty={<p data-empty-slot>empty</p>}
        more={<span data-more />}
        table={<table data-table />}
        {...intl(locale)}
      />,
    ),
  )

describe('titleKeyOf', () => {
  it.each([
    ['articles', 'ownerArticles', 'lists.myArticles'],
    ['articles', 'admin', 'lists.allArticles'],
    ['courses', 'fellowCourses', 'lists.myCourses'],
    ['courses', 'admin', 'lists.allCourses'],
  ] as const)('titleKeyOf(%s, %s) is %s', (collection, kind, key) => {
    expect(titleKeyOf(collection, kind)).toBe(key)
    for (const locale of ['en', 'ar'] as const) expect(typeof lookup(locale, key)).toBe('string')
  })
})

describe('emptyStateOf', () => {
  const CREATE = '/admin/collections/articles/create'
  it.each<[ListCollection, ListKind, string | null, object]>([
    [
      'articles',
      'ownerArticles',
      CREATE,
      {
        titleKey: 'lists.empty.ownerArticles.title',
        bodyKey: 'lists.empty.ownerArticles.body',
        nextKey: 'lists.empty.ownerArticles.next',
        action: { labelKey: 'lists.writeArticle', href: CREATE, external: true },
      },
    ],
    [
      'articles',
      'ownerArticles',
      null,
      {
        titleKey: 'lists.empty.ownerArticles.title',
        bodyKey: 'lists.empty.ownerArticles.body',
        nextKey: 'lists.empty.ownerArticles.next',
      },
    ],
    [
      'articles',
      'admin',
      CREATE,
      { titleKey: 'lists.empty.adminArticles.title', bodyKey: 'lists.empty.adminArticles.body' },
    ],
    [
      'courses',
      'fellowCourses',
      '/admin/collections/courses/create',
      {
        titleKey: 'lists.empty.fellowCourses.title',
        bodyKey: 'lists.empty.fellowCourses.body',
        action: {
          labelKey: 'lists.proposeCourse',
          href: '/admin/collections/courses/create',
          external: true,
        },
      },
    ],
    [
      'courses',
      'admin',
      null,
      {
        titleKey: 'lists.empty.adminCourses.title',
        bodyKey: 'lists.empty.adminCourses.body',
        action: { labelKey: 'lists.openDashboard', href: '/admin', external: true },
      },
    ],
  ])('emptyStateOf(%s, %s, %s)', (collection, kind, href, expected) => {
    const state = emptyStateOf(collection, kind, href)
    expect(state).toEqual(expected)
    const keys = [state.titleKey, state.bodyKey, state.nextKey, state.action?.labelKey]
    for (const locale of ['en', 'ar'] as const)
      for (const key of keys.filter(Boolean))
        expect(typeof lookup(locale, key!), `${locale} ${key}`).toBe('string')
  })
})

describe('ListRowBody', () => {
  const badges = (page: Document) => [...page.querySelectorAll('[data-status-badge]')]
  const buttons = (page: Document) =>
    [...page.querySelectorAll('[data-key]')].map((button) => [
      button.getAttribute('data-key'),
      button.getAttribute('href'),
    ])

  it.each(STATUS_KEYS)(
    'a card puts its tags on the cover and has no next-step sentence (%s)',
    (key) => {
      const page = renderRow(listRow({ key }))
      expect(page.querySelector('[data-slot] [data-status-badge]')).not.toBeNull()
      expect(page.querySelector('[data-next-action]')).toBeNull()
      expect(page.body.textContent).not.toContain(lookup('en', nextAction(key, 'owner')!.labelKey))
    },
  )

  it('a card that is not under review opens its page and, when the owner may change it, edits', () => {
    expect(buttons(renderRow(listRow({ id: 42, key: 'draft' })))).toEqual([
      ['open', '/en/tower/articles/42'],
      ['edit', '/admin/collections/articles/42'],
    ])
  })

  it.each(['owner', 'admin'] as const)(
    'a card under review says Review and opens the Inbox, for the %s alike',
    (viewer) => {
      const page = renderRow(listRow({ id: 42, key: 'submitted' }), { viewer })
      expect(buttons(page)[0]).toEqual(['review', '/en/tower/inbox?item=articles:42'])
      const title = page.querySelector('a[data-row-title]')!
      expect(title.getAttribute('href')).toBe('/en/tower/inbox?item=articles:42')
      expect(title.hasAttribute('data-open-id')).toBe(false)
    },
  )

  it.each(STATUS_KEYS)('every badge shows its icon (%s)', (key) => {
    const page = renderRow(listRow({ key }))
    expect(badges(page)).toHaveLength(statusBadge(key).length)
    for (const badge of badges(page)) expect(badge.querySelectorAll('svg')).toHaveLength(1)
  })

  it('a row with no cover shows an empty frame with only its tags on it', () => {
    const slot = renderRow(listRow()).querySelector('[data-slot]')!
    expect(slot.querySelector('img')).toBeNull()
    expect(slot.textContent).toBe(
      [...slot.querySelectorAll('[data-status-badge]')].map((badge) => badge.textContent).join(''),
    )
  })

  it('a row with a cover shows it with no alt text', () => {
    const img = renderRow(listRow({ cover: '/media/cover.jpg' })).querySelector('[data-slot] img')!
    expect(img.getAttribute('src')).toContain(encodeURIComponent('/media/cover.jpg'))
    expect(img.getAttribute('alt')).toBe('')
  })

  it('the title link opens the portal page, and the side panel on a plain click', () => {
    const title = renderRow(listRow({ id: 42, key: 'draft' })).querySelector('a[data-row-title]')!
    expect(title.getAttribute('href')).toBe('/en/tower/articles/42')
    expect(title.getAttribute('data-open-id')).toBe('42')
    expect(title.textContent).toBe('A title')
    expect(title.querySelector('bdi')).not.toBeNull()
  })

  it('the title link sets no direction of its own: the title is isolated, the row keeps the page direction', () => {
    const link = renderRow(listRow({ title: 'Latin title' }), { locale: 'ar' }).querySelector(
      'a[data-row-title]',
    )!
    expect(link.closest('[dir]')).toBeNull()
    expect(link.querySelector('bdi')!.textContent).toBe('Latin title')
  })

  it('an untitled row names itself', () => {
    expect(
      renderRow(listRow({ title: null })).querySelector('a[data-row-title]')!.textContent,
    ).toBe('Untitled article')
    expect(
      renderRow({ ...COURSE, title: null }).querySelector('a[data-row-title]')!.textContent,
    ).toBe('Untitled course')
  })

  it('a course row has no applicant link and no Participants link', () => {
    const page = renderRow({ ...COURSE, key: 'published', group: 'teachingNow' })
    expect(page.querySelector('[data-applicants]')).toBeNull()
    expect(page.querySelector('a[data-row-title]')!.getAttribute('href')).toBe(
      '/en/tower/courses/1',
    )
  })

  it('a course card names its type, season and year; its sessions are in the table and the panel', () => {
    const meta = renderRow(COURSE).querySelector('[data-meta]')!.textContent
    expect(meta).toBe('Core course · Spring 2026')
  })

  it('a course row names its type and season in Arabic', () => {
    const meta = renderRow(COURSE, { locale: 'ar' }).querySelector('[data-meta]')!.textContent!
    expect(meta).toContain(messagesOf.ar.Study.filters.types.core)
    expect(meta).toContain(messagesOf.ar.Study.filters.seasons.spring)
    expect(meta).toContain('٢٠٢٦')
    expect(meta).not.toMatch(LATIN_DIGIT)
  })

  it('a course with no cycle and no type has no meta line', () => {
    const page = renderRow({
      ...COURSE,
      course: { type: null, season: null, year: null, held: 0, total: 3, waitingApplicants: 0 },
    })
    expect(page.querySelector('[data-meta]')).toBeNull()
  })

  it.each([
    ['en', 'owner', 1, '1 applicant waits. View list'],
    ['en', 'admin', 3, '3 applicants wait. View list'],
    ['ar', 'owner', 3, '٣ متقدمين ينتظرون. عرض القائمة'],
  ] as const)(
    'a course with applicants that wait links to them (%s, %s, %i)',
    (locale, viewer, waitingApplicants, text) => {
      const row = { ...COURSE, id: 8, course: { ...COURSE.course, waitingApplicants } }
      const link = renderRow(row, { viewer, locale }).querySelector('[data-applicants] a')!
      expect(link.textContent).toBe(text)
      expect(link.getAttribute('href')).toBe(`/${locale}/tower/applicants?course=8`)
    },
  )

  it('a course with no applicants that wait has no applicants link', () => {
    expect(renderRow(COURSE).querySelector('[data-applicants]')).toBeNull()
  })

  it('an Arabic row writes its numbers in Arabic digits', () => {
    const meta = renderRow(listRow({ key: 'submitted', waitingSince: '2026-11-19T12:00:00Z' }), {
      viewer: 'admin',
      locale: 'ar',
    }).querySelector('[data-meta]')!.textContent!
    expect(meta).toMatch(ARABIC_DIGIT)
    expect(meta).not.toMatch(LATIN_DIGIT)
  })

  it('a live course with edits waiting shows two badges', () => {
    expect(
      badges(renderRow({ ...COURSE, key: 'published_edits', group: 'teachingNow' })),
    ).toHaveLength(2)
  })

  it.each(['en', 'ar'] as const)(
    'the admin row names the owners and how long it waits (%s)',
    (locale) => {
      const owners = ['Ann Writer', 'Bo Author']
      const meta = renderRow(
        listRow({ key: 'submitted', owners, waitingSince: '2026-11-19T12:00:00Z' }),
        { viewer: 'admin', locale },
      ).querySelector('[data-meta]')!.textContent!
      expect(meta).toContain(serverFormatter(locale).list(owners))
      expect(meta).toContain(serverTranslator('Portal', locale)('lists.meta.waiting', { days: 3 }))
    },
  )

  it.each([
    ['en', 'Waiting since today'],
    ['ar', 'ينتظر منذ اليوم'],
  ] as const)('an admin row that waits since today says so, not "0 days" (%s)', (locale, line) => {
    for (const waitingSince of ['2026-11-22T11:00:00Z', '2026-11-22T12:00:00Z']) {
      const meta = renderRow(listRow({ key: 'submitted', owners: [], waitingSince }), {
        viewer: 'admin',
        locale,
      }).querySelector('[data-meta]')!.textContent!
      expect(meta).toContain(line)
      expect(meta).not.toMatch(/\b0\b|٠/)
    }
  })

  it('an admin row that waits one day says one day', () => {
    const meta = renderRow(
      listRow({ key: 'submitted', owners: [], waitingSince: '2026-11-21T12:00:00Z' }),
      { viewer: 'admin' },
    ).querySelector('[data-meta]')!.textContent!
    expect(meta).toContain('Waiting 1 day')
  })

  it('an owner row names no owner and no wait', () => {
    const meta = renderRow(
      listRow({ key: 'submitted', owners: ['Ann Writer'], waitingSince: '2026-11-19T12:00:00Z' }),
    ).querySelector('[data-meta]')!.textContent!
    expect(meta).toBe('Updated 2 days ago · Public')
  })
})

describe('ListViewBody', () => {
  it.each(['en', 'ar'] as const)(
    'the rows are one grid of cards in the order given, with no group sections, then Show more (%s)',
    (locale) => {
      const page = renderView(
        result(
          [listRow({ id: 1, key: 'changes_requested' }), listRow({ id: 2, key: 'published' })],
          4,
        ),
        { locale },
      )
      expect(page.querySelectorAll('section, h2')).toHaveLength(0)
      expect(page.querySelector('[data-list-rows]')?.getAttribute('data-view')).toBe('grid')
      expect(
        [...page.querySelectorAll('ol > li a[data-row-title]')].map((a) => a.getAttribute('href')),
      ).toEqual([`/${locale}/tower/articles/1`, `/${locale}/tower/articles/2`])
      expect(page.querySelector('[data-more]')).not.toBeNull()
    },
  )

  it('the table view shows the table in place of the cards, and keeps Show more', () => {
    const page = renderView(result([listRow({ id: 1 })]), { view: 'table' })
    expect(page.querySelector('[data-list-rows]')?.getAttribute('data-view')).toBe('table')
    expect(page.querySelector('ol')).toBeNull()
    expect(page.querySelector('[data-table]')).not.toBeNull()
    expect(page.querySelector('[data-more]')).not.toBeNull()
  })

  it('a list with no row renders the empty slot', () => {
    const page = renderView(result([], 0))
    expect(page.querySelector('[data-empty-slot]')).not.toBeNull()
    expect(page.querySelector('[data-list-rows]')).toBeNull()
  })

  it('a search with no result offers Clear search', () => {
    const page = renderView(result([], 3), { query: { q: 'zz', narrowed: false } })
    expect(page.body.textContent).toContain('No results for "zz".')
    expect(page.querySelector('bdi')!.textContent).toBe('zz')
    expect(page.querySelector('a')!.textContent).toBe('Clear search')
    expect(page.querySelector('a')!.getAttribute('href')).toBe(HREFS.clearSearch)
    expect(page.querySelector('[data-empty-slot]')).toBeNull()
  })

  it('a tab or a filter with no row says so and offers Show all', () => {
    const page = renderView(result([], 3), { query: { q: null, narrowed: true } })
    expect(page.body.textContent).toContain(lookup('en', 'lists.noneFiltered'))
    expect(page.querySelector('a')!.textContent).toBe('Show all')
    expect(page.querySelector('a')!.getAttribute('href')).toBe(HREFS.showAll)
  })

  it('a narrowed list with rows shows them and no empty state', () => {
    const page = renderView(result([listRow({ key: 'changes_requested' })], 3), {
      query: { q: null, narrowed: true },
    })
    expect(page.querySelectorAll('ol > li')).toHaveLength(1)
    expect(page.querySelector('[data-empty-slot]')).toBeNull()
  })

  it('a list whose rows are gone shows the empty slot', () => {
    expect(renderView(result([], 3)).querySelector('[data-empty-slot]')).not.toBeNull()
  })

  it('a failed load shows the error line and Retry', () => {
    const page = renderView('failed')
    expect(page.body.textContent).toContain('The list could not load.')
    expect(page.querySelector('a')!.textContent).toBe('Retry')
    expect(page.querySelector('a')!.getAttribute('href')).toBe(HREFS.retry)
    expect(page.querySelector('[data-list-rows]')).toBeNull()
  })
})

describe('failureOf', () => {
  it('keeps the name, the message and the code of an error', () => {
    const error = Object.assign(new Error('connection refused'), { code: 'ECONNREFUSED' })
    expect(failureOf(error)).toEqual({
      name: 'Error',
      message: 'connection refused',
      code: 'ECONNREFUSED',
    })
  })

  it('leaves out the rest of the object: a query, its values, a stack', () => {
    const error = Object.assign(new Error('boom'), {
      query: 'select * from articles where title like $1',
      parameters: ['secret search'],
      data: { email: 'a@b.c' },
    })
    expect(Object.keys(failureOf(error)).sort()).toEqual(['code', 'message', 'name'])
    expect(JSON.stringify(failureOf(error))).not.toMatch(/secret|select|a@b\.c/)
  })

  it('reads a thrown value that is not an error', () => {
    expect(failureOf('text')).toEqual({ name: 'string', message: 'text', code: null })
    expect(failureOf(null)).toEqual({ name: 'object', message: 'null', code: null })
  })
})

describe('resultOrFailed', () => {
  it('a load that throws gives failed and logs once', async () => {
    const logged: unknown[] = []
    const error = new Error('down')
    expect(
      await resultOrFailed(
        () => Promise.reject(error),
        (e) => logged.push(e),
      ),
    ).toBe('failed')
    expect(logged).toEqual([error])
  })

  it('a load that resolves gives its result', async () => {
    const loaded: ListResult = { rows: [], matched: 0, hasMore: false, total: 0, counts: [] }
    const logged: unknown[] = []
    expect(
      await resultOrFailed(
        () => Promise.resolve(loaded),
        (e) => logged.push(e),
      ),
    ).toBe(loaded)
    expect(logged).toEqual([])
  })
})

describe('PortalPageHeader (taste T-025: one header, the current crumb is the h1)', () => {
  const header = (primary?: { label: string; href: string }) =>
    doc(
      renderToStaticMarkup(
        <IntlProvider locale="en">
          <PortalPageHeader title="My articles" primary={primary} />
        </IntlProvider>,
      ),
    )

  it('has one h1, the current crumb under Pigeon Tower, and the primary is a plain link', () => {
    const page = header({ label: 'New article', href: '/admin/collections/articles/create' })
    expect(page.querySelectorAll('h1')).toHaveLength(1)
    expect(page.querySelector('h1')!.textContent).toBe('My articles')
    expect(page.querySelector('h1')!.getAttribute('aria-current')).toBe('page')
    const [parent, primary] = [...page.querySelectorAll('a')]
    expect(parent!.textContent).toBe('Pigeon Tower')
    expect(parent!.getAttribute('href')).toBe('/en/tower')
    expect(primary!.textContent).toBe('New article')
    expect(primary!.getAttribute('href')).toBe('/admin/collections/articles/create')
  })

  it('with no primary the only link is the parent crumb', () => {
    expect([...header().querySelectorAll('a')].map((a) => a.textContent)).toEqual(['Pigeon Tower'])
  })
})
