import { expect, test, type Browser, type Page, type Request } from '@playwright/test'
import Color from 'colorjs.io'
import { createTranslator } from 'next-intl'
import { getPayload, type Payload } from 'payload'

import config from '../src/payload.config.js'
import { formatsOf } from '../src/i18n/formats'
import { ratio } from '../src/portal/theme/contrast'
import { login } from '../testing/login.test-utils'
import { createTracker, uniq } from '../testing/payload.fixture'
import {
  holdSpacesMode,
  inContext as inContextAt,
  LOCALES,
  MESSAGES,
  portalWorld,
  WIDTHS,
  type Locale,
  type PortalAccount,
  type PortalWorld,
  type StorageState,
} from '../testing/portal.fixture'
import { axeOver, gotoSettled, known, landed } from '../testing/portal-e2e.test-utils'
import { listWorld, type ListWorld } from '../testing/portal-lists.fixture'

type Reader = 'student' | 'teacher' | 'writer' | 'admin'
type Viewport = (typeof WIDTHS)[keyof typeof WIDTHS]

const DESKTOP = WIDTHS.desktop
const ARTICLES = '/tower/articles'
const COURSES = '/tower/courses'

const { track, cleanup } = createTracker()
let payload: Payload
let world: PortalWorld
let lists: ListWorld
let spaces: Awaited<ReturnType<typeof holdSpacesMode>>
let baseURL: string | undefined
const states = {} as Record<Reader, StorageState>

const inContext = (
  browser: Browser,
  options: { viewport: Viewport; reader: Reader },
  run: (page: Page) => Promise<void>,
) =>
  inContextAt(browser, { baseURL, viewport: options.viewport, state: states[options.reader] }, run)

const listPath = (path: string, locale: Locale, query = '') => `/${locale}${path}${query}`
const titleHrefs = (page: Page) =>
  page
    .locator('[data-list-rows] a[data-row-title]')
    .evaluateAll((links) => links.map((a) => a.getAttribute('href')))
const translator = (locale: Locale) =>
  createTranslator({
    locale,
    messages: MESSAGES[locale],
    namespace: 'Portal',
    formats: formatsOf(locale),
  })
const tabsGroup = (page: Page, locale: Locale) =>
  page.getByRole('group', { name: MESSAGES[locale].Portal.lists.tabs.label, exact: true })
const tabOf = (page: Page, locale: Locale, label: string) =>
  tabsGroup(page, locale).getByRole('button', {
    name: new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s`),
  })
const searchBox = (page: Page, locale: Locale) =>
  page.getByRole('search').getByRole('searchbox', { name: MESSAGES[locale].Portal.lists.search })
const showMore = (page: Page, locale: Locale) =>
  page.getByRole('link', { name: MESSAGES[locale].Portal.lists.showMore, exact: true })

const noResultsText = (locale: Locale, query: string) =>
  [translator(locale).rich('lists.noResults', { query, bdi: (chunks) => chunks })].flat().join('')

const colourOf = (page: Page, value: string) =>
  page.evaluate((css) => {
    const probe = document.createElement('span')
    probe.style.color = css
    document.body.append(probe)
    const colour = getComputedStyle(probe).color
    probe.remove()
    return colour
  }, value)

const cardParts = (page: Page) =>
  page.locator('[data-list-rows] li').evaluateAll((cards) =>
    cards.map((card) => ({
      tags: card.querySelectorAll('[data-status-badge]').length,
      next: card.querySelector('[data-next-action]') !== null,
      targets: card.querySelectorAll('a, button').length,
      title: card.querySelector('a[data-row-title]')?.getAttribute('href') ?? null,
      opens: card.querySelector('a[data-row-title]')?.hasAttribute('data-open-id') ?? false,
    })),
  )

const sidePanel = (page: Page) => page.locator('[data-side-panel], [role="dialog"]')

test.describe('portal lists', () => {
  test.describe.configure({ mode: 'serial', timeout: 300_000 })

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(600_000)
    baseURL = test.info().project.use.baseURL
    payload = await getPayload({ config, key: uniq('portal-lists') })
    spaces = await holdSpacesMode(payload)
    await spaces.set('on')
    world = await portalWorld(payload, track)
    lists = await listWorld(payload, track, world)
    const accounts: Record<Reader, PortalAccount> = {
      student: world.accounts.student,
      teacher: lists.teacher,
      writer: lists.writer,
      admin: world.accounts.admin,
    }
    for (const reader of Object.keys(accounts) as Reader[]) {
      const context = await browser.newContext({ baseURL })
      try {
        await login({ page: await context.newPage(), user: accounts[reader], next: '/en/tower' })
        states[reader] = await context.storageState()
      } finally {
        await context.close()
      }
    }
  })

  test.afterAll(async () => {
    try {
      await cleanup(payload)
    } finally {
      await spaces.release()
    }
  })

  test.describe('rows, groups and the header', () => {
    for (const locale of LOCALES)
      for (const viewport of Object.values(WIDTHS)) {
        const at = `${locale} ${viewport.width}`

        test(`every card is one target that opens the side panel, with one status tag and no next-step sentence (${at})`, async ({
          browser,
        }) => {
          for (const [reader, path] of [
            ['student', ARTICLES],
            ['teacher', COURSES],
            ['writer', ARTICLES],
          ] as const)
            await inContext(browser, { viewport, reader }, async (page) => {
              await gotoSettled(page, listPath(path, locale))
              await expect(
                page.locator('section[data-list-group], [data-list-rows] h2'),
              ).toHaveCount(0)
              const cards = await cardParts(page)
              expect(cards.length, reader).toBeGreaterThan(0)
              for (const card of cards) {
                expect(card.tags).toBe(1)
                expect(card.next).toBe(false)
                expect(card.targets).toBe(1)
                expect(card.title).not.toBeNull()
                expect(card.opens).toBe(true)
              }
            })
        })

        test(`Suggested puts what waits on the reader first (${at})`, async ({ browser }) => {
          await inContext(browser, { viewport, reader: 'student' }, async (page) => {
            await gotoSettled(page, listPath(ARTICLES, locale))
            const hrefs = await titleHrefs(page)
            const at = (key: keyof typeof lists.articles) =>
              hrefs.indexOf(`/${locale}/tower/articles/${lists.articles[key]}`)
            const first = Math.max(at('changes_requested'), at('published_edits_returned'))
            expect(at('changes_requested')).toBeGreaterThanOrEqual(0)
            expect(first).toBeLessThan(at('draft'))
            expect(first).toBeLessThan(at('published'))
          })
        })

        test(`an item under review opens in the side panel, whose main action is Review, to the Inbox (${at})`, async ({
          browser,
        }) => {
          for (const reader of ['writer', 'student'] as const)
            await inContext(browser, { viewport, reader }, async (page) => {
              await gotoSettled(page, listPath(ARTICLES, locale))
              const inbox = `/${locale}/tower/inbox?item=articles:${lists.articles.submitted}`
              const title = page.locator(
                `[data-list-rows] a[data-open-id="${lists.articles.submitted}"]`,
              )
              await expect(title).toHaveAttribute('href', inbox)
              await title.click()
              const review = sidePanel(page).locator('[data-key="review"]')
              await expect(review).toHaveAttribute('href', inbox)
              await expect(review).toHaveAccessibleName(
                MESSAGES[locale].Portal.lists.actions.review,
              )
              expect(new URL(page.url()).pathname).toBe(listPath(ARTICLES, locale))
            })
        })

        test(`a live course with edits waiting shows its last change on the card, and both badges in the panel (${at})`, async ({
          browser,
        }) => {
          await inContext(browser, { viewport, reader: 'teacher' }, async (page) => {
            await gotoSettled(page, listPath(COURSES, locale))
            const id = lists.courses.published_edits
            const row = page.locator(`[data-list-rows] li:has(a[data-open-id="${id}"])`)
            await expect(row.locator('[data-status-badge]')).toHaveCount(1)
            await expect(row.locator('[data-status-badge]')).toHaveText(
              MESSAGES[locale].Portal.status.editsInReview,
            )
            await row.locator('a[data-open-id]').click()
            await expect(sidePanel(page).locator('[data-status-badge]')).toHaveCount(2)
          })
        })

        test(`a course card links only to its own page or Inbox thread, never to applicants (${at})`, async ({
          browser,
        }) => {
          await inContext(browser, { viewport, reader: 'teacher' }, async (page) => {
            await gotoSettled(page, listPath(COURSES, locale))
            const cards = await cardParts(page)
            expect(cards).toHaveLength(6)
            for (const card of cards) {
              expect(card.targets).toBe(1)
              expect(card.title).toMatch(
                /^\/(en|ar)\/tower\/(courses\/\d+|inbox\?item=courses:\d+)$/,
              )
            }
          })
        })
      }

    for (const locale of LOCALES) {
      const t = MESSAGES[locale].Portal.lists

      test(`header buttons open the admin create pages (${locale})`, async ({ browser }) => {
        const newArticle = (page: Page) =>
          page.locator('main header').getByRole('link', { name: t.newArticle, exact: true })
        const propose = (page: Page) =>
          page.locator('main header').getByRole('link', { name: t.proposeCourse, exact: true })
        const create = '/admin/collections/articles/create'
        for (const reader of ['student', 'writer', 'admin'] as const)
          await inContext(browser, { viewport: DESKTOP, reader }, async (page) => {
            await gotoSettled(page, listPath(ARTICLES, locale))
            await expect(page.locator('[data-list-rows] li').first()).toBeVisible()
            await expect(newArticle(page)).toHaveAttribute('href', create)
          })
        await inContext(browser, { viewport: DESKTOP, reader: 'teacher' }, async (page) => {
          await gotoSettled(page, listPath(ARTICLES, locale))
          await expect(page.locator('[data-list-rows]')).toHaveCount(0)
          await expect(newArticle(page)).toHaveCount(0)
          await expect(
            page.locator('main').getByRole('link', { name: t.writeArticle, exact: true }),
          ).toHaveAttribute('href', create)
        })
        for (const reader of ['teacher', 'writer'] as const)
          await inContext(browser, { viewport: DESKTOP, reader }, async (page) => {
            await gotoSettled(page, listPath(COURSES, locale))
            await expect(propose(page)).toHaveAttribute('href', '/admin/collections/courses/create')
          })
        await inContext(browser, { viewport: DESKTOP, reader: 'admin' }, async (page) => {
          await gotoSettled(page, listPath(COURSES, locale))
          await expect(page.getByRole('heading', { level: 1 })).toHaveText(t.allCourses)
          await expect(propose(page)).toHaveCount(0)
        })
      })

      test(`each list's title is its H1 — CILAS (${locale})`, async ({ browser }) => {
        for (const [reader, path, h1] of [
          ['student', ARTICLES, t.myArticles],
          ['teacher', ARTICLES, t.myArticles],
          ['teacher', COURSES, t.myCourses],
          ['writer', ARTICLES, t.allArticles],
          ['writer', COURSES, t.allCourses],
        ] as const)
          await inContext(browser, { viewport: DESKTOP, reader }, async (page) => {
            await gotoSettled(page, listPath(path, locale))
            await expect(page.getByRole('heading', { level: 1 })).toHaveText(h1)
            await expect(page).toHaveTitle(`${h1} — CILAS`)
          })
      })

      test(`a student gets not found on Courses (${locale})`, async ({ browser }) => {
        await inContext(browser, { viewport: DESKTOP, reader: 'student' }, async (page) => {
          const response = await gotoSettled(page, listPath(COURSES, locale))
          expect(response?.status()).toBe(404)
        })
      })
    }
  })

  test.describe('tabs, search and Show more', () => {
    for (const locale of LOCALES)
      for (const viewport of Object.values(WIDTHS)) {
        const at = `${locale} ${viewport.width}`
        const t = MESSAGES[locale].Portal.lists

        test(`a page shows 50 cards, then Show more (${at})`, async ({ browser }) => {
          await inContext(browser, { viewport, reader: 'student' }, async (page) => {
            await gotoSettled(page, listPath(ARTICLES, locale))
            await expect(page.locator('[data-list-rows] li')).toHaveCount(50)
            await expect(showMore(page, locale)).toHaveCount(1)
          })
        })

        test(`status tabs and search show above 6 rows and stay under a tab (${at})`, async ({
          browser,
        }) => {
          await inContext(browser, { viewport, reader: 'student' }, async (page) => {
            await gotoSettled(page, listPath(ARTICLES, locale))
            await expect(tabsGroup(page, locale)).toBeVisible()
            await expect(searchBox(page, locale)).toBeVisible()
            const tab = (label: string) => tabOf(page, locale, label)
            await expect(tab(t.tabs.all)).toHaveAttribute('aria-pressed', 'true')
            await tab(t.group.needsYou).click()
            await landed(page, (url) => url.searchParams.get('show') === 'needsYou')
            await expect(tab(t.group.needsYou)).toHaveAttribute('aria-pressed', 'true')
            await expect(tab(t.tabs.all)).toHaveAttribute('aria-pressed', 'false')
            await expect(page.locator('[data-list-rows] li')).toHaveCount(2)
            await expect(searchBox(page, locale)).toBeVisible()
            await tab(t.tabs.all).click()
            await landed(page, (url) => !url.searchParams.has('show'))
            await expect(page.locator('[data-list-rows] li')).toHaveCount(50)

            await searchBox(page, locale).fill(lists.titles.beta)
            await searchBox(page, locale).press('Enter')
            await landed(page, (url) => url.searchParams.get('q') === lists.titles.beta)
            await expect(page.locator('[data-list-rows] li')).toHaveCount(1)
            await expect(tabsGroup(page, locale)).toBeVisible()
            await expect(searchBox(page, locale)).toHaveValue(lists.titles.beta)

            const none = 'zq nothing matches this'
            await searchBox(page, locale).fill(none)
            await searchBox(page, locale).press('Enter')
            await landed(page, (url) => url.searchParams.get('q') === none)
            await expect(page.getByText(noResultsText(locale, none))).toBeVisible()
            await expect(page.locator('main bdi', { hasText: none })).toHaveCount(1)
            await page.getByRole('link', { name: t.clearSearch, exact: true }).click()
            await landed(page, (url) => !url.searchParams.has('q'))
            await expect(page.locator('[data-list-rows] li')).toHaveCount(50)
          })
        })

        test(`a small list has no tabs and no search (${at})`, async ({ browser }) => {
          await inContext(browser, { viewport, reader: 'teacher' }, async (page) => {
            await gotoSettled(page, listPath(COURSES, locale))
            await expect(page.locator('[data-list-rows] li').first()).toBeVisible()
            await expect(tabsGroup(page, locale)).toHaveCount(0)
            await expect(page.getByRole('search')).toHaveCount(0)
          })
        })
      }

    for (const viewport of Object.values(WIDTHS)) {
      test(`Show more moves focus to the first new row (en ${viewport.width})`, async ({
        browser,
      }) => {
        await inContext(browser, { viewport, reader: 'student' }, async (page) => {
          await gotoSettled(page, listPath(ARTICLES, 'en'))
          const more = showMore(page, 'en')
          await expect(more).toHaveCount(1)
          for (let i = 0; i < 200; i++) {
            await page.keyboard.press('Tab')
            if (await more.evaluate((el) => el === document.activeElement)) break
          }
          await expect(more).toBeFocused()
          const announced = await page.locator('[data-portal-live]').evaluateHandle((live) => {
            const texts: string[] = []
            new MutationObserver(() => {
              if (live.textContent) texts.push(live.textContent)
            }).observe(live, { childList: true, characterData: true, subtree: true })
            return texts
          })
          const rscInFlight = new Set<Request>()
          const waiting: (() => void)[] = []
          const rscIdle = () => {
            if (rscInFlight.size === 0) return Promise.resolve()
            return new Promise<void>((resolve) => waiting.push(resolve))
          }
          page.on('request', (request) => {
            if (request.headers().rsc === '1') rscInFlight.add(request)
          })
          const settle = (request: Request) => {
            if (rscInFlight.delete(request) && rscInFlight.size === 0)
              for (const resolve of waiting.splice(0)) resolve()
          }
          page.on('requestfinished', settle)
          page.on('requestfailed', settle)
          await page.keyboard.press('Enter')
          await landed(page, (url) => url.searchParams.get('page') === '2')
          const rows = page.locator('[data-list-rows] li')
          await expect(rows.nth(50).locator('a[data-row-title]')).toBeFocused()
          const added = (await rows.count()) - 50
          expect(added).toBeGreaterThan(0)
          await expect.poll(() => new URL(page.url()).searchParams.has('focus')).toBe(false)
          const message = translator('en')('lists.moreRows', { count: added })
          await expect(page.locator('[data-portal-live]')).toHaveText(message)
          await rscIdle()
          await expect(rows.nth(50).locator('a[data-row-title]')).toBeFocused()
          expect(new URL(page.url()).searchParams.has('focus')).toBe(false)
          const texts = await announced.jsonValue()
          expect(texts.filter((text) => text === message)).toHaveLength(1)
        })
      })

      for (const [reader, path] of [
        ['student', ARTICLES],
        ['teacher', COURSES],
      ] as const)
        test(`a keyboard walk reaches every part of ${path} (${reader}, en ${viewport.width})`, async ({
          browser,
        }) => {
          const phone = viewport.width < 700
          await inContext(browser, { viewport, reader }, async (page) => {
            await gotoSettled(page, listPath(path, 'en'))
            await expect(page.locator('[data-list-rows] li').first()).toBeVisible()
            const shownControls = reader === 'student'
            const inPageOrder = await page.evaluate(() => [
              'row',
              ...(document.querySelector('[data-list-rows] > a') ? ['more'] : []),
            ])
            const stops: { part: string; outline: string; textField: boolean }[] = []
            let wrapped = false
            for (let i = 0; i < 400 && !wrapped; i++) {
              await page.keyboard.press('Tab')
              const stop = await page.evaluate(() => {
                const el = document.activeElement
                if (!el || el === document.body) return null
                const part = el.matches('a[href="#main"]')
                  ? 'skip'
                  : el.closest('[data-portal-rail] nav')
                    ? 'sidebar'
                    : el.closest('[data-portal-rail] footer') && window.innerWidth >= 700
                      ? 'footer'
                      : el.closest('[data-portal-rail]')
                        ? 'header'
                        : el.closest('[data-portal-page-header] > div:first-child')
                          ? 'primary'
                          : el.closest('[role="search"]')
                            ? 'search'
                            : el.closest('main [data-portal-page-header] [role="group"]')
                              ? 'controls'
                              : el.closest('main [data-portal-page-header]')
                                ? 'tools'
                                : el.closest('[data-list-rows] li')
                                  ? 'row'
                                  : el.closest('[data-list-rows]')
                                    ? 'more'
                                    : el.closest('nav')
                                      ? 'bar'
                                      : 'other'
                return {
                  part,
                  outline: getComputedStyle(el).outlineStyle,
                  textField: el.matches('input:not([type="checkbox"], [type="radio"])'),
                }
              })
              if (!stop) continue
              wrapped = stop.part === 'skip' && stops.length > 0
              if (!wrapped) stops.push(stop)
            }
            expect(wrapped, 'the walk came back to the skip link').toBe(true)
            const runs = (parts: string[]) => parts.filter((part, i, all) => part !== all[i - 1])
            const expected = [
              'skip',
              ...(phone ? [] : ['header', 'sidebar', 'footer']),
              'primary',
              ...(shownControls ? ['controls', 'search', 'tools', 'controls'] : []),
              ...inPageOrder,
              ...(phone ? ['bar'] : []),
            ]
            expect(runs(stops.map((stop) => stop.part))).toEqual(runs(expected))
            expect(stops.filter((stop) => !stop.textField && stop.outline === 'none')).toEqual([])
            if (shownControls) {
              const box = searchBox(page, 'en')
              const border = () =>
                box.evaluate((input) => getComputedStyle(input.parentElement!).borderColor)
              const background = await page
                .locator('main')
                .evaluate((main) => getComputedStyle(main).backgroundColor)
              await page.evaluate(() => (document.activeElement as HTMLElement).blur())
              const rest = await border()
              await box.focus()
              await expect.poll(border).not.toBe(rest)
              await expect
                .poll(async () => ratio(new Color(await border()), new Color(background)))
                .toBeGreaterThanOrEqual(3)
            }
          })
        })
    }
  })

  test.describe('accessibility and layout', () => {
    const targets = (page: Page) =>
      page
        .locator(
          '[data-list-rows] li a, main [data-portal-page-header] [role="group"] button, [data-list-rows] > a',
        )
        .filter({ visible: true })
        .evaluateAll((els) =>
          els.map((el) => {
            const text = el.textContent
            const own = el.getBoundingClientRect()
            if (!el.matches('[data-list-rows] li a'))
              return { w: own.width, h: own.height, text, unreached: [] as string[] }
            const overlay = getComputedStyle(el, '::after')
            let box = { x: own.x, y: own.y, w: own.width, h: own.height }
            if (overlay.position === 'absolute' && overlay.content !== 'none') {
              let holder = el.parentElement
              while (holder && getComputedStyle(holder).position === 'static')
                holder = holder.parentElement
              if (holder) {
                const style = getComputedStyle(holder)
                const rect = holder.getBoundingClientRect()
                box = {
                  x: rect.left + parseFloat(style.borderLeftWidth) + parseFloat(overlay.left),
                  y: rect.top + parseFloat(style.borderTopWidth) + parseFloat(overlay.top),
                  w: parseFloat(overlay.width),
                  h: parseFloat(overlay.height),
                }
              }
            }
            el.scrollIntoView({ block: 'center', behavior: 'instant' })
            const moved = el.getBoundingClientRect()
            const dx = moved.x - own.x
            const dy = moved.y - own.y
            const inset = 3
            const unreached = (
              [
                ['top-left', 0, 0],
                ['top-right', 1, 0],
                ['bottom-left', 0, 1],
                ['bottom-right', 1, 1],
                ['centre', 0.5, 0.5],
              ] as const
            )
              .filter(([, fx, fy]) => {
                const x = box.x + dx + inset + (box.w - 2 * inset) * fx
                const y = box.y + dy + inset + (box.h - 2 * inset) * fy
                const hit = document.elementFromPoint(x, y)
                return !hit || (hit !== el && !el.contains(hit))
              })
              .map(([name]) => name)
            return { w: box.w, h: box.h, text, unreached }
          }),
        )
    const small = (list: { w: number; h: number; unreached: string[] }[], min: number) =>
      list.filter((box) => box.w < min || box.h < min || box.unreached.length > 0)

    test('the row link, each tab and Show more are at least 24x24 (en 1440)', async ({
      browser,
    }) => {
      await inContext(browser, { viewport: DESKTOP, reader: 'student' }, async (page) => {
        await gotoSettled(page, listPath(ARTICLES, 'en'))
        await expect(showMore(page, 'en')).toHaveCount(1)
        const found = await targets(page)
        expect(found.length).toBeGreaterThan(50)
        expect(small(found, 24)).toEqual([])
      })
    })

    for (const view of ['grid', 'list'])
      test(`the row link, each tab and Show more are 44x44 under a coarse pointer (en, ${view})`, async ({
        browser,
      }) => {
        const context = await browser.newContext({
          baseURL,
          viewport: WIDTHS.phone,
          storageState: states.student,
          hasTouch: true,
          isMobile: true,
        })
        try {
          const page = await context.newPage()
          await gotoSettled(page, listPath(ARTICLES, 'en', `?view=${view}`))
          expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true)
          await expect(showMore(page, 'en')).toHaveCount(1)
          expect(small(await targets(page), 44)).toEqual([])
        } finally {
          await context.close()
        }
      })

    test('the parent crumb is 44x44 under a coarse pointer (en 768)', async ({ browser }) => {
      const context = await browser.newContext({
        baseURL,
        viewport: { width: 768, height: 900 },
        storageState: states.student,
        hasTouch: true,
        isMobile: true,
      })
      try {
        const page = await context.newPage()
        await gotoSettled(page, listPath(ARTICLES, 'en'))
        expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true)
        const crumb = page
          .getByRole('navigation', { name: MESSAGES.en.Portal.header.breadcrumb })
          .getByRole('link')
        const box = (await crumb.boundingBox())!
        expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44)
      } finally {
        await context.close()
      }
    })

    const ROLE_OF = { student: 'student', teacher: 'fellow', writer: 'admin' } as const
    for (const locale of LOCALES)
      for (const [reader, path] of [
        ['student', ARTICLES],
        ['teacher', ARTICLES],
        ['teacher', COURSES],
        ['writer', ARTICLES],
        ['writer', COURSES],
      ] as const)
        test(`axe finds no violation on ${path} (${reader} ${locale} 1440, light, dark, search)`, async ({
          browser,
        }) => {
          const route = listPath(path, locale)
          const allowed = known(route, ROLE_OF[reader], locale, DESKTOP.width)
          for (const colorScheme of ['light', 'dark'] as const) {
            const context = await browser.newContext({
              baseURL,
              viewport: DESKTOP,
              storageState: states[reader],
              colorScheme,
            })
            try {
              const page = await context.newPage()
              await gotoSettled(page, route)
              await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme)
              await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
              expect(await axeOver(page, allowed), colorScheme).toEqual({})
              if (reader === 'student') {
                await gotoSettled(page, `${route}?q=${encodeURIComponent(lists.titles.beta)}`)
                await expect(page.locator('[data-list-rows] li')).toHaveCount(1)
                await searchBox(page, locale).focus()
                expect(await axeOver(page, allowed), `${colorScheme} search`).toEqual({})
              }
            } finally {
              await context.close()
            }
          }
        })

    for (const locale of LOCALES)
      test(`reflow at 320 and 720 (student ${locale})`, async ({ browser }) => {
        for (const width of [320, 720])
          await inContextAt(
            browser,
            { baseURL, viewport: { width, height: 800 }, state: states.student },
            async (page) => {
              await gotoSettled(page, listPath(ARTICLES, locale))
              await expect(page.locator('[data-list-rows] li').first()).toBeVisible()
              expect(
                await page.evaluate(
                  () => document.documentElement.scrollWidth <= window.innerWidth,
                ),
                `${width}`,
              ).toBe(true)
            },
          )
      })

    test('on a phone a one-row list sits right under the header, with no blank band (en)', async ({
      browser,
    }) => {
      await inContext(browser, { viewport: WIDTHS.phone, reader: 'student' }, async (page) => {
        await gotoSettled(
          page,
          listPath(ARTICLES, 'en', `?q=${encodeURIComponent(lists.titles.beta)}`),
        )
        await expect(page.locator('[data-list-rows] li')).toHaveCount(1)
        const gap = await page.evaluate(
          () => document.querySelector('main')!.getBoundingClientRect().top,
        )
        expect(gap).toBeLessThanOrEqual(1)
      })
    })

    test('under more contrast each card shows its edge and its tag the strong border (en)', async ({
      browser,
    }) => {
      await inContext(browser, { viewport: DESKTOP, reader: 'student' }, async (page) => {
        await gotoSettled(page, listPath(ARTICLES, 'en'))
        const edges = () =>
          page.evaluate(() => {
            const row = document.querySelector('[data-list-rows] li')!
            return {
              row: getComputedStyle(row).borderBlockEndColor,
              badge: getComputedStyle(row.querySelector('[data-status-badge]')!)
                .borderBlockEndColor,
            }
          })
        const normal = await edges()
        await page.emulateMedia({ contrast: 'more' })
        const strong = await colourOf(page, 'var(--border-strong)')
        await expect.poll(async () => (await edges()).row).toBe(strong)
        const more = await edges()
        expect(more.row).not.toBe(normal.row)
        expect(more.badge).toBe(strong)
        expect(more.badge).not.toBe(normal.badge)
      })
    })

    test('a click on the search field outside its input focuses the input (en)', async ({
      browser,
    }) => {
      await inContext(browser, { viewport: DESKTOP, reader: 'student' }, async (page) => {
        await gotoSettled(page, listPath(ARTICLES, 'en'))
        const box = searchBox(page, 'en')
        const shell = await box.evaluate((input) => {
          const rect = input.parentElement!.getBoundingClientRect()
          return { x: rect.x, y: rect.y, height: rect.height }
        })
        await page.mouse.click(shell.x + 3, shell.y + shell.height / 2)
        await expect(box).toBeFocused()
      })
    })

    test('a title opens the side panel beside the list; J steps; the header toggle hides and reopens it; Escape inside it closes it (en)', async ({
      browser,
    }) => {
      const panel = MESSAGES.en.Portal.lists.panel
      await inContext(browser, { viewport: DESKTOP, reader: 'student' }, async (page) => {
        await gotoSettled(page, listPath(ARTICLES, 'en'))
        const titles = page.locator('[data-list-rows] a[data-open-id]')
        const [first, second] = await titles.evaluateAll((links) =>
          links.slice(0, 2).map((a) => ({
            id: (a as HTMLElement).dataset.openId!,
            title: a.textContent!.trim(),
          })),
        )
        await titles.first().click()
        const aside = page.getByRole('complementary', { name: first!.title })
        await expect(aside).toBeVisible()
        await expect(page.getByRole('dialog')).toHaveCount(0)
        await expect(aside.getByRole('tab', { name: panel.details })).toBeVisible()
        await expect(aside.getByRole('button', { name: /close/i })).toHaveCount(0)
        expect(new URL(page.url()).searchParams.get('open')).toBe(first!.id)
        await page.keyboard.press('j')
        const next = page.getByRole('complementary', { name: second!.title })
        await expect(next).toBeVisible()
        expect(new URL(page.url()).searchParams.get('open')).toBe(second!.id)
        const toggle = page.getByRole('button', { name: panel.toggle, exact: true })
        await expect(toggle).toHaveAttribute('aria-expanded', 'true')
        await toggle.click()
        await expect(page.getByRole('complementary')).toHaveCount(0)
        await expect(toggle).toHaveAttribute('aria-expanded', 'false')
        await toggle.click()
        await expect(next).toBeVisible()
        await next.getByRole('button', { name: panel.previous }).focus()
        await page.keyboard.press('Escape')
        await expect(page.getByRole('complementary')).toHaveCount(0)
        expect(new URL(page.url()).searchParams.has('open')).toBe(false)
        await expect(page.locator(`a[data-open-id="${second!.id}"]`)).toBeFocused()
      })
    })

    test('below 1080 the side panel is a drawer with its close button (en 900)', async ({
      browser,
    }) => {
      await inContextAt(
        browser,
        { baseURL, viewport: { width: 900, height: 900 }, state: states.student },
        async (page) => {
          await gotoSettled(page, listPath(ARTICLES, 'en'))
          const title = page.locator('[data-list-rows] a[data-open-id]').first()
          await title.click()
          const dialog = page.getByRole('dialog')
          await expect(dialog).toBeVisible()
          await page.keyboard.press('Escape')
          await expect(dialog).toHaveCount(0)
          await expect(title).toBeFocused()
        },
      )
    })

    test('a tab starts the list again at page one (en)', async ({ browser }) => {
      await inContext(browser, { viewport: DESKTOP, reader: 'student' }, async (page) => {
        await gotoSettled(page, listPath(ARTICLES, 'en', '?page=2'))
        await expect(page.locator('[data-list-rows] li').nth(50)).toBeVisible()
        await expect(tabsGroup(page, 'en').getByRole('button')).toHaveCount(6)
        await tabOf(page, 'en', MESSAGES.en.Portal.lists.group.published).click()
        await landed(page, (url) => url.searchParams.get('show') === 'published')
        expect(new URL(page.url()).searchParams.has('page')).toBe(false)
      })
    })

    test('a filter narrows the list and Clear brings it back; the sort menu orders it (en)', async ({
      browser,
    }) => {
      const t = MESSAGES.en.Portal.lists
      await inContext(browser, { viewport: DESKTOP, reader: 'student' }, async (page) => {
        await gotoSettled(page, listPath(ARTICLES, 'en'))
        const header = page.locator('main [data-portal-page-header]')
        await header.getByRole('button', { name: t.filter.tier }).click()
        await page.getByRole('menuitemcheckbox', { name: new RegExp(`^${t.tier.public}`) }).click()
        await landed(page, (url) => url.searchParams.get('tier') === 'public')
        await page.keyboard.press('Escape')
        const metas = await page
          .locator('[data-list-rows] [data-meta]')
          .evaluateAll((lines) => lines.map((line) => line.textContent))
        expect(metas.length).toBeGreaterThan(0)
        for (const meta of metas) expect(meta).toContain(t.tier.public)
        await header.getByRole('button', { name: t.filter.clear }).click()
        await landed(page, (url) => !url.searchParams.has('tier'))

        await header.getByRole('button', { name: new RegExp(`^${t.sort.label}`) }).click()
        await page.getByRole('menuitemradio', { name: t.sort.titleAsc }).click()
        await landed(page, (url) => url.searchParams.get('sort') === 'title')
        const titles = await page
          .locator('[data-list-rows] a[data-row-title]')
          .evaluateAll((links) => links.map((a) => a.textContent!.trim()))
        const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })
        expect(titles).toEqual([...titles].sort(collator.compare))
      })
    })

    test('lists load with spaces off', async ({ browser }) => {
      await spaces.set('off')
      try {
        for (const [reader, path] of [
          ['student', ARTICLES],
          ['teacher', COURSES],
        ] as const)
          await inContext(browser, { viewport: DESKTOP, reader }, async (page) => {
            const response = await gotoSettled(page, listPath(path, 'en'))
            expect(response?.status()).toBe(200)
            await expect(page.locator('[data-list-rows] li').first()).toBeVisible()
          })
      } finally {
        await spaces.set('on')
      }
    })
  })
})
