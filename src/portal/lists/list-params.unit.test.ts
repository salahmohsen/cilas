import { describe, expect, it } from 'vitest'

import { MAX_SEARCH_CHARS } from './groups'
import {
  controlsShown,
  DEFAULT_PARAMS,
  hrefOf,
  moreKindOf,
  nextPage,
  parseListParams,
  searchKeeps,
  type ListParams,
} from './list-params'

const params = (overrides: Partial<ListParams> = {}) => ({ ...DEFAULT_PARAMS, ...overrides })
const articles = (query: Record<string, string | string[] | undefined>) =>
  parseListParams(query, 'ownerArticles', 'articles')
const courses = (query: Record<string, string | string[] | undefined>) =>
  parseListParams(query, 'fellowCourses', 'courses')

describe('parseListParams', () => {
  it('reads nothing as the defaults: the grid, Suggested, page one', () => {
    expect(articles({})).toEqual(DEFAULT_PARAMS)
    expect(DEFAULT_PARAMS).toEqual({
      q: null,
      show: null,
      filters: { tier: [], type: [], cycle: [] },
      view: 'grid',
      sort: { key: 'suggested', direction: 'desc' },
      page: 1,
      focus: false,
      open: null,
    })
  })

  it.each([
    ['ownerArticles', 'needsYou', 'needsYou'],
    ['ownerArticles', 'teachingNow', null],
    ['fellowCourses', 'teachingNow', 'teachingNow'],
    ['admin', 'waitingOnAuthor', 'waitingOnAuthor'],
    ['admin', 'all', null],
    ['admin', '', null],
  ] as const)('a %s list takes only its own groups as tabs (%j)', (kind, show, expected) => {
    expect(parseListParams({ show }, kind, 'articles').show).toBe(expected)
  })

  it.each([
    ['grid', 'grid'],
    ['table', 'table'],
    ['list', 'grid'],
    [undefined, 'grid'],
  ])('view is grid or table, grid by default (%j)', (view, expected) => {
    expect(articles({ view }).view).toBe(expected)
  })

  it.each([
    ['suggested', { key: 'suggested', direction: 'desc' }],
    ['-updated', { key: 'updated', direction: 'desc' }],
    ['updated', { key: 'updated', direction: 'asc' }],
    ['title', { key: 'title', direction: 'asc' }],
    ['-title', { key: 'title', direction: 'desc' }],
    ['-suggested', { key: 'suggested', direction: 'desc' }],
    ['owner', { key: 'suggested', direction: 'desc' }],
    [undefined, { key: 'suggested', direction: 'desc' }],
  ])('sort is one of the menu orders, Suggested by default (%j)', (sort, expected) => {
    expect(articles({ sort }).sort).toEqual(expected)
  })

  it('an article list filters by tier only, in a fixed order, once each', () => {
    expect(
      articles({ tier: 'community,public,owner,public', type: 'CORE', cycle: '3' }).filters,
    ).toEqual({ tier: ['public', 'community'], type: [], cycle: [] })
  })

  it('a course list filters by type and by cycle; a cycle is a whole positive id', () => {
    expect(
      courses({ tier: 'public', type: 'LAB,CORE,NOPE', cycle: '9,abc,-1,3,9' }).filters,
    ).toEqual({ tier: [], type: ['CORE', 'LAB'], cycle: [3, 9] })
  })

  it.each([
    [undefined, 1],
    ['3', 3],
    ['0', 1],
    ['abc', 1],
    ['999', 20],
  ])('page is a count from 1 to 20 (%j)', (page, expected) => {
    expect(articles({ page }).page).toBe(expected)
  })

  it.each([
    ['more', true],
    ['published', false],
    [undefined, false],
  ])('focus is the Show more mark only (%j)', (focus, expected) => {
    expect(articles({ focus }).focus).toBe(expected)
  })

  it.each([
    ['12', 12],
    ['0', null],
    ['1.5', null],
    ['abc', null],
  ])('open is a document id (%j)', (open, expected) => {
    expect(articles({ open }).open).toBe(expected)
  })

  it('q is trimmed, cut to 100 characters, and empty is null', () => {
    expect(articles({ q: '  hello  ' }).q).toBe('hello')
    expect(articles({ q: 'x'.repeat(150) }).q).toHaveLength(MAX_SEARCH_CHARS)
    expect(articles({ q: '   ' }).q).toBeNull()
    expect(articles({ q: ['first', 'second'] }).q).toBe('first')
  })

  it('q drops control characters, a null byte among them', () => {
    expect(articles({ q: 'he\0llo' }).q).toBe('hello')
    expect(articles({ q: '\0\0' }).q).toBeNull()
  })
})

describe('hrefOf', () => {
  it.each(['en', 'ar'] as const)(
    'prefixes the locale and leaves out default values, in a fixed order (%s)',
    (locale) => {
      expect(hrefOf('/tower/articles', DEFAULT_PARAMS, locale)).toBe(`/${locale}/tower/articles`)
      expect(
        hrefOf(
          '/tower/courses',
          params({
            open: 7,
            focus: true,
            page: 3,
            sort: { key: 'title', direction: 'asc' },
            view: 'table',
            filters: { tier: [], type: ['CORE'], cycle: [4, 5] },
            show: 'teachingNow',
            q: 'a b',
          }),
          locale,
        ),
      ).toBe(
        `/${locale}/tower/courses?q=a+b&show=teachingNow&type=CORE&cycle=4%2C5&view=table&sort=title&page=3&focus=more&open=7`,
      )
    },
  )

  it('gives back what parseListParams reads', () => {
    const value = params({
      q: 'café & co',
      show: 'needsYou',
      filters: { tier: [], type: ['LAB'], cycle: [2] },
      view: 'table',
      sort: { key: 'updated', direction: 'asc' },
      page: 4,
      focus: true,
      open: 42,
    })
    const href = hrefOf('/tower/courses', value, 'en')
    const query = Object.fromEntries(new URL(href, 'http://x').searchParams)
    expect(courses(query)).toEqual(value)
  })
})

describe('searchKeeps', () => {
  it('keeps the tab, the filters, the view and the order, and drops the page and the panel', () => {
    expect(
      searchKeeps(
        params({
          show: 'needsYou',
          filters: { tier: ['public'], type: [], cycle: [] },
          view: 'table',
          sort: { key: 'title', direction: 'desc' },
          page: 3,
          open: 9,
        }),
      ),
    ).toEqual({
      show: 'needsYou',
      tier: 'public',
      type: null,
      cycle: null,
      view: 'table',
      sort: '-title',
    })
  })
})

describe('controlsShown', () => {
  it.each([
    [6, {}, false],
    [7, {}, true],
    [0, { q: 'x' }, false],
    [2, { q: 'x' }, true],
    [2, { show: 'needsYou' as const }, true],
    [2, { filters: { tier: ['public' as const], type: [], cycle: [] } }, true],
  ])('controlsShown(%j, %j) is %j', (total, overrides, shown) => {
    expect(controlsShown(total, params(overrides))).toBe(shown)
  })
})

describe('Show more', () => {
  it.each([
    [1, 2],
    [19, 20],
    [20, null],
  ])('nextPage gives the next count, and null at 20 (%j)', (page, expected) => {
    expect(nextPage(params({ page }))).toBe(expected)
  })

  it.each([
    [null, 1, 'link'],
    [null, 20, 'pageCap'],
    ['x', 19, 'link'],
    ['x', 20, 'pageCapSearch'],
  ] as const)('moreKindOf(%j, %j) is %j', (q, page, more) => {
    expect(moreKindOf(params({ q, page }))).toBe(more)
  })
})
