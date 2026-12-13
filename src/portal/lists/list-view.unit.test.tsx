import { JSDOM } from 'jsdom'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import type { Locale } from '@/i18n/routing'
import { WRITING_FIGURES } from '@/components/riso-tile'
import { STATUS_KEYS, leadBadge, nextAction } from '@/lib/review-status'

import { IntlProvider, messagesOf } from '../../../testing/intl.test-utils'
import { serverFormatter, serverTranslator } from '../../../testing/server-intl.test-utils'
import { emptyStateOf, titleKeyOf } from './empty-states'
import type { ListCollection, ListKind } from './groups'
import type { ListViewMode } from './list-params'
import { ListCard, ListLine, panelFactsOf } from './list-row'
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

type RowOptions = { viewer?: 'owner' | 'admin'; locale?: Locale; view?: ListViewMode }

const renderRow = (
  row: ListRow,
  { viewer = 'owner', locale = 'en', view = 'grid' }: RowOptions = {},
) => {
  const Row = view === 'grid' ? ListCard : ListLine
  return doc(
    renderToStaticMarkup(
      <ul>
        <Row row={row} viewer={viewer} {...intl(locale)} />
      </ul>,
    ),
  )
}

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

const VIEWS = ['grid', 'list'] as const

describe('ListCard and ListLine', () => {
  const badges = (page: Document) => [...page.querySelectorAll('[data-status-badge]')]
  const meta = (row: ListRow, options?: RowOptions) =>
    renderRow(row, options).querySelector('[data-meta]')?.textContent ?? null

  describe.each(VIEWS)('the %s view', (view) => {
    it.each(STATUS_KEYS)(
      'a row is one target: its title link, with no other link or button, one status tag and no next-step sentence (%s)',
      (key) => {
        const page = renderRow(listRow({ key }), { view })
        expect(page.querySelectorAll('a, button')).toHaveLength(1)
        expect(page.querySelector('a[data-row-title]')).not.toBeNull()
        expect(badges(page)).toHaveLength(1)
        expect(badges(page)[0]!.textContent).toBe(lookup('en', leadBadge(key).labelKey))
        expect(badges(page)[0]!.querySelectorAll('svg')).toHaveLength(1)
        expect(page.querySelector('[data-next-action]')).toBeNull()
        expect(page.body.textContent).not.toContain(
          lookup('en', nextAction(key, 'owner')!.labelKey),
        )
      },
    )

    it.each(['owner', 'admin'] as const)(
      'every row opens the side panel, an item under review too; a new tab goes to the Inbox for it (%s)',
      (viewer) => {
        const review = renderRow(listRow({ id: 42, key: 'submitted' }), { viewer, view })
        const title = review.querySelector('a[data-row-title]')!
        expect(title.getAttribute('data-open-id')).toBe('42')
        expect(title.getAttribute('href')).toBe('/en/tower/inbox?item=articles:42')
        const draft = renderRow(listRow({ id: 43, key: 'draft' }), { view })
        expect(draft.querySelector('a[data-row-title]')!.getAttribute('href')).toBe(
          '/en/tower/articles/43',
        )
      },
    )

    it('the title link names its line as its description, so a screen reader hears the status', () => {
      const page = renderRow(listRow({ key: 'changes_requested' }), { view })
      const id = page.querySelector('a[data-row-title]')!.getAttribute('aria-describedby')!
      expect(page.getElementById(id)!.textContent).toContain(
        lookup('en', leadBadge('changes_requested').labelKey),
      )
    })

    it('the title is isolated and sets no direction of its own; an untitled row names itself', () => {
      const link = renderRow(listRow({ title: 'Latin title' }), {
        locale: 'ar',
        view,
      }).querySelector('a[data-row-title]')!
      expect(link.closest('[dir]')).toBeNull()
      expect(link.querySelector('bdi')!.textContent).toBe('Latin title')
      expect(
        renderRow(listRow({ title: null }), { view }).querySelector('a[data-row-title]')!
          .textContent,
      ).toBe('Untitled article')
      expect(
        renderRow({ ...COURSE, title: null }, { view }).querySelector('a[data-row-title]')!
          .textContent,
      ).toBe('Untitled course')
    })

    it('an Arabic row writes its numbers in Arabic digits', () => {
      const text = renderRow(COURSE, { locale: 'ar', view }).body.textContent!
      expect(text).toMatch(ARABIC_DIGIT)
      expect(text).not.toMatch(LATIN_DIGIT)
    })

    it('a course with applicants that wait shows no link to them: the panel has it', () => {
      const row = { ...COURSE, course: { ...COURSE.course, waitingApplicants: 3 } }
      expect(renderRow(row, { view }).querySelectorAll('a')).toHaveLength(1)
    })
  })

  it('a card line holds the words, then the figure: a course its type and cycle, an article its tier and last change', () => {
    expect(meta(COURSE)).toBe('Core course · Spring 2026')
    expect(meta(listRow())).toBe('Public · 2 days ago')
  })

  it('an admin card names the authors in place of the tier, and not how long it waits', () => {
    const owners = ['Ann Writer', 'Bo Author']
    const line = meta(listRow({ key: 'submitted', owners, waitingSince: '2026-11-19T12:00:00Z' }), {
      viewer: 'admin',
    })!
    expect(line).toBe(`${serverFormatter('en').list(owners)} · 2 days ago`)
  })

  it('a list row puts the figure on its rail: a course its cycle, an article its last change', () => {
    expect(meta(COURSE, { view: 'list' })).toBe('Spring 2026')
    expect(meta(listRow(), { view: 'list' })).toBe('2 days ago')
  })

  it('a course with no cycle and no type has an empty line', () => {
    const bare = { ...COURSE, course: { ...COURSE.course, type: null, season: null, year: null } }
    expect(meta(bare)).toBe('')
  })

  it('a card with no cover prints the bare paper tile, a book for a course and folios for an article', () => {
    const figure = (row: ListRow) => {
      const slot = renderRow(row).querySelector('[data-slot]')!
      expect(slot.querySelector('img')).toBeNull()
      expect(slot.querySelector('[data-ink]')!.getAttribute('data-ink')).toBe('paper')
      return slot.querySelectorAll('path')[1]!.getAttribute('d')
    }
    expect(figure(COURSE)).toBe(WRITING_FIGURES.olive)
    expect(figure(listRow())).toBe(WRITING_FIGURES.cobalt)
  })

  it('a card with a cover shows it with no alt text and no tile', () => {
    const page = renderRow(listRow({ cover: '/media/cover.jpg' }))
    const img = page.querySelector('[data-slot] img')!
    expect(img.getAttribute('src')).toContain(encodeURIComponent('/media/cover.jpg'))
    expect(img.getAttribute('alt')).toBe('')
    expect(page.querySelector('[data-slot] [data-ink]')).toBeNull()
  })
})

describe('panelFactsOf', () => {
  it('a course lists its type, cycle, sessions held and last change', () => {
    expect(panelFactsOf(COURSE, 'owner', intl('en'))).toEqual([
      'Core course',
      'Spring 2026',
      '5 of 12 sessions done',
      'Updated 2 days ago',
    ])
  })

  it.each(['en', 'ar'] as const)(
    'an admin sees the authors and how long an item waits (%s)',
    (locale) => {
      const owners = ['Ann Writer', 'Bo Author']
      const facts = panelFactsOf(
        listRow({ key: 'submitted', owners, waitingSince: '2026-11-19T12:00:00Z' }),
        'admin',
        intl(locale),
      )
      expect(facts).toContain(serverFormatter(locale).list(owners))
      expect(facts).toContain(serverTranslator('Portal', locale)('lists.meta.waiting', { days: 3 }))
    },
  )

  it.each([
    ['en', '2026-11-22T11:00:00Z', 'Waiting since today'],
    ['ar', '2026-11-22T12:00:00Z', 'ينتظر منذ اليوم'],
    ['en', '2026-11-21T12:00:00Z', 'Waiting 1 day'],
  ] as const)(
    'a wait of less than two days reads in words, not "0 days" (%s, %s)',
    (locale, since, line) => {
      const facts = panelFactsOf(
        listRow({ key: 'submitted', waitingSince: since }),
        'admin',
        intl(locale),
      )
      expect(facts).toContain(line)
    },
  )

  it('an owner sees no authors and no wait', () => {
    expect(
      panelFactsOf(
        listRow({ key: 'submitted', owners: ['Ann Writer'], waitingSince: '2026-11-19T12:00:00Z' }),
        'owner',
        intl('en'),
      ),
    ).toEqual(['Public', 'Updated 2 days ago'])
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

  it('the list view shows the rows in place of the cards, in the same order, and keeps Show more', () => {
    const page = renderView(result([listRow({ id: 1 }), listRow({ id: 2 })]), { view: 'list' })
    expect(page.querySelector('[data-list-rows]')?.getAttribute('data-view')).toBe('list')
    expect(page.querySelector('.pub-study-grid')).toBeNull()
    expect(
      [...page.querySelectorAll('ol.pub-reveal-rows > li a[data-row-title]')].map((a) =>
        a.getAttribute('data-open-id'),
      ),
    ).toEqual(['1', '2'])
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
