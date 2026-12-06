import { describe, expect, it } from 'vitest'

import { MAX_PAGES, MAX_SEARCH_CHARS } from './groups'
import {
  controlsShown,
  DEFAULT_PARAMS,
  hrefOf,
  moreKindOf,
  nextPages,
  parseListParams,
  type ListParams,
} from './list-params'

const params = (overrides: Partial<ListParams> = {}) => ({ ...DEFAULT_PARAMS, ...overrides })

describe('parseListParams', () => {
  it('reads nothing as the defaults', () => {
    expect(parseListParams({}, 'ownerArticles')).toEqual(DEFAULT_PARAMS)
    expect(DEFAULT_PARAMS).toEqual({
      q: null,
      show: null,
      view: 'grid',
      sort: { key: 'updated', direction: 'desc' },
      open: null,
      pages: {},
      focus: null,
    })
  })

  it.each([
    ['ownerArticles', 'needsYou', 'needsYou'],
    ['ownerArticles', 'withEditors', 'withEditors'],
    ['ownerArticles', 'teachingNow', null],
    ['fellowCourses', 'teachingNow', 'teachingNow'],
    ['fellowCourses', 'inProgress', null],
    ['admin', 'waitingOnAuthor', 'waitingOnAuthor'],
    ['admin', 'drafts', null],
    ['admin', 'all', null],
    ['admin', 'NEEDSYOU', null],
    ['admin', '', null],
  ] as const)('a %s list takes only its own groups as tabs (%j)', (kind, show, expected) => {
    expect(parseListParams({ show }, kind).show).toBe(expected)
  })

  it.each([
    ['grid', 'grid'],
    ['list', 'list'],
    ['table', 'table'],
    ['cards', 'grid'],
    [undefined, 'grid'],
  ])('view is grid, list or table, grid by default (%j)', (view, expected) => {
    expect(parseListParams({ view }, 'admin').view).toBe(expected)
  })

  it.each([
    ['title', { key: 'title', direction: 'asc' }],
    ['-title', { key: 'title', direction: 'desc' }],
    ['updated', { key: 'updated', direction: 'asc' }],
    ['-updated', { key: 'updated', direction: 'desc' }],
    ['owner', { key: 'updated', direction: 'desc' }],
    ['--title', { key: 'updated', direction: 'desc' }],
    [undefined, { key: 'updated', direction: 'desc' }],
  ])('sort is a key with an optional minus, newest first by default (%j)', (sort, expected) => {
    expect(parseListParams({ sort }, 'admin').sort).toEqual(expected)
  })

  it.each([
    ['12', 12],
    ['0', null],
    ['-1', null],
    ['1.5', null],
    ['abc', null],
    ['99999999999', null],
  ])('open is a document id (%j)', (open, expected) => {
    expect(parseListParams({ open }, 'admin').open).toBe(expected)
  })

  it.each([
    ['2', 2],
    ['20', MAX_PAGES],
    ['21', MAX_PAGES],
    ['1', undefined],
    ['0', undefined],
    ['-3', undefined],
    ['2.5', undefined],
    ['abc', undefined],
    ['', undefined],
  ])('a page count is an integer from 1 to MAX_PAGES (%j), else 1', (value, expected) => {
    expect(parseListParams({ published: value }, 'ownerArticles').pages.published).toBe(expected)
  })

  it('each paged group has its own count, and teaching names Teaching now', () => {
    expect(
      parseListParams({ published: '3', teaching: '4', closed: '5' }, 'ownerArticles').pages,
    ).toEqual({
      published: 3,
      teachingNow: 4,
      closed: 5,
    })
  })

  it('q is trimmed, cut to 100 characters, and empty is null', () => {
    expect(parseListParams({ q: '  hello  ' }, 'ownerArticles').q).toBe('hello')
    expect(parseListParams({ q: 'x'.repeat(150) }, 'ownerArticles').q).toHaveLength(
      MAX_SEARCH_CHARS,
    )
    expect(parseListParams({ q: '   ' }, 'ownerArticles').q).toBeNull()
    expect(parseListParams({ q: ['first', 'second'] }, 'ownerArticles').q).toBe('first')
  })

  it('q is the searched term: two characters at least, the first five words, one space between', () => {
    expect(parseListParams({ q: 'a' }, 'ownerArticles').q).toBeNull()
    expect(parseListParams({ q: ' a ' }, 'ownerArticles').q).toBeNull()
    expect(parseListParams({ q: 'ab' }, 'ownerArticles').q).toBe('ab')
    expect(parseListParams({ q: 'one  two\tthree four five six seven' }, 'ownerArticles').q).toBe(
      'one two three four five',
    )
  })

  it('q drops control characters, a null byte among them', () => {
    expect(parseListParams({ q: 'he\0llo' }, 'ownerArticles').q).toBe('hello')
    expect(parseListParams({ q: '\u0007\u001b[0m' }, 'ownerArticles').q).toBe('[0m')
    expect(parseListParams({ q: '\0\0' }, 'ownerArticles').q).toBeNull()
    expect(parseListParams({ q: 'a\u007fb\u0085c' }, 'ownerArticles').q).toBe('abc')
  })

  it.each([
    ['published', 'published'],
    ['teaching', 'teachingNow'],
    ['closed', 'closed'],
    ['teachingNow', null],
    ['needsYou', null],
  ])('focus takes only the three paged groups (%j)', (focus, expected) => {
    expect(parseListParams({ focus }, 'ownerArticles').focus).toBe(expected)
  })
})

describe('hrefOf', () => {
  it.each(['en', 'ar'] as const)(
    'hrefOf prefixes the locale and leaves out default values, in a fixed order (%s)',
    (locale) => {
      expect(hrefOf('/tower/articles', DEFAULT_PARAMS, locale)).toBe(`/${locale}/tower/articles`)
      expect(
        hrefOf(
          '/tower/courses',
          params({
            focus: 'teachingNow',
            pages: { closed: 2, teachingNow: 3 },
            show: 'teachingNow',
            view: 'table',
            sort: { key: 'title', direction: 'asc' },
            open: 7,
            q: 'a b',
          }),
          locale,
        ),
      ).toBe(
        `/${locale}/tower/courses?q=a+b&show=teachingNow&view=table&sort=title&teaching=3&closed=2&focus=teaching&open=7`,
      )
    },
  )

  it('hrefOf gives back what parseListParams reads', () => {
    const value = params({
      q: 'café & co',
      show: 'inProgress',
      view: 'list',
      sort: { key: 'title', direction: 'desc' },
      open: 42,
      pages: { published: 4 },
      focus: 'published',
    })
    const href = hrefOf('/tower/articles', value, 'en')
    const query = Object.fromEntries(new URL(href, 'http://x').searchParams)
    expect(parseListParams(query, 'ownerArticles')).toEqual(value)
  })
})

describe('controlsShown', () => {
  it.each([
    [6, {}, false],
    [7, {}, true],
    [0, { q: 'x' }, false],
    [0, { show: 'needsYou' as const }, false],
    [2, { q: 'x' }, true],
    [2, { show: 'needsYou' as const }, true],
  ])('controlsShown(%j, %j) is %j', (total, overrides, shown) => {
    expect(controlsShown(total, params(overrides))).toBe(shown)
  })
})

describe('nextPages', () => {
  it.each([
    [undefined, 2],
    [19, 20],
    [20, null],
  ])('nextPages gives the next count, and null at MAX_PAGES (%j)', (count, expected) => {
    expect(nextPages(params({ pages: count ? { published: count } : {} }), 'published')).toBe(
      expected,
    )
  })
})

describe('moreKindOf', () => {
  it.each([
    [null, undefined, 'link'],
    [null, 19, 'link'],
    [null, 20, 'pageCap'],
    ['x', undefined, 'link'],
    ['x', 19, 'link'],
    ['x', 20, 'pageCapSearch'],
  ] as const)('moreKindOf(%j, %j) is %j', (q, count, more) => {
    expect(moreKindOf(params({ q, pages: count ? { published: count } : {} }), 'published')).toBe(
      more,
    )
  })

  it('a group other than the one at MAX_PAGES still links', () => {
    expect(moreKindOf(params({ pages: { published: 20 } }), 'closed')).toBe('link')
  })
})
