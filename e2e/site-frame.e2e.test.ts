import { expect, test, type Browser, type Page } from '@playwright/test'
import { getPayload, type Payload } from 'payload'

import { consentAccept } from '../src/lib/spaces-write'
import config from '../src/payload.config.js'
import { login } from '../testing/login.test-utils'
import { createTracker, uniq, uniqEmail } from '../testing/payload.fixture'
import {
  ACCOUNT_ROLES,
  inContext as inContextAt,
  LOCALES,
  MESSAGES,
  PASSWORD,
  ROLES,
  WIDTHS,
  type Locale,
  type PortalRole,
  type StorageState,
} from '../testing/portal.fixture'

const DIRECTIONS = { en: 'ltr', ar: 'rtl' } as const
type Viewport = (typeof WIDTHS)[keyof typeof WIDTHS]
const DESKTOP = WIDTHS.desktop

const { track, cleanup } = createTracker()
let payload: Payload
let baseURL: string | undefined
const states = {} as Record<PortalRole, StorageState>
const emails = {} as Record<PortalRole, string>
const articles = {} as Record<Locale, string>

const inContext = (
  browser: Browser,
  options: { viewport: Viewport; state?: StorageState },
  run: (page: Page) => Promise<void>,
) => inContextAt(browser, { baseURL, ...options }, run)

const firstArticlePath = async (page: Page, locale: Locale) => {
  await page.goto(`/${locale}`)
  const href = await page
    .locator(`main a[href^="/${locale}/articles/"]`)
    .first()
    .getAttribute('href')
  expect(href).not.toBeNull()
  return href!
}

const expectFrame = async (
  page: Page,
  locale: Locale,
  expected: { status: number; ld: number; deadlines: number },
  status: number,
) => {
  expect(status).toBe(expected.status)
  await expect(page.locator('header.site-header')).toHaveCount(1)
  await expect(page.locator('header.site-header')).toBeVisible()
  await expect(page.locator('main.max-w-page')).toHaveCount(1)
  await expect(page.getByRole('contentinfo')).toBeVisible()
  await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(expected.ld)
  await expect(page.locator('.deadline-message')).toHaveCount(expected.deadlines)
  await expect(page.locator('html')).toHaveAttribute('lang', locale)
  await expect(page.locator('html')).toHaveAttribute('dir', DIRECTIONS[locale])
}

const SIGNED_OUT = [
  { name: 'home', open: (locale: Locale) => `/${locale}`, status: 200, ld: 1, deadlines: 0 },
  { name: 'an article', open: 'article', status: 200, ld: 2, deadlines: 0 },
  { name: 'login', open: (locale: Locale) => `/${locale}/login`, status: 200, ld: 1, deadlines: 0 },
  {
    name: 'a welcome page',
    open: (locale: Locale) => `/${locale}/welcome/e2e-token`,
    status: 200,
    ld: 1,
    deadlines: 0,
  },
  {
    name: 'a page that does not exist',
    open: (locale: Locale) => `/${locale}/e2e-no-such-page`,
    status: 404,
    ld: 1,
    deadlines: 0,
  },
] as const

const SIGNED_IN = [
  { name: 'home', open: (locale: Locale) => `/${locale}`, ld: 1, deadlines: 0 },
  { name: 'an article', open: 'article', ld: 2, deadlines: 0 },
] as const

test.describe('site frame', () => {
  test.describe.configure({ mode: 'serial', timeout: 300_000 })

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(300_000)
    baseURL = test.info().project.use.baseURL
    payload = await getPayload({ config, key: uniq('site-frame') })
    for (const locale of LOCALES)
      await inContext(browser, { viewport: DESKTOP }, async (page) => {
        articles[locale] = await firstArticlePath(page, locale)
      })
    for (const role of ROLES) {
      const email = uniqEmail(`site-frame-${role}`)
      emails[role] = email
      const user = track(
        'users',
        await payload.create({
          collection: 'users',
          data: { email, password: PASSWORD, roles: [...ACCOUNT_ROLES[role]] },
          overrideAccess: true,
        }),
      )
      expect({ role, roles: user.roles, person: user.person != null }).toEqual({
        role,
        roles: [...ACCOUNT_ROLES[role]],
        person: role !== 'admin',
      })
      expect((await consentAccept({ payload, user })).ok).toBe(true)
      const context = await browser.newContext({ baseURL })
      try {
        await login({
          page: await context.newPage(),
          user: { email, password: PASSWORD },
          next: '/en/contact',
        })
        states[role] = await context.storageState()
      } finally {
        await context.close()
      }
    }
  })

  test.afterAll(async () => {
    test.setTimeout(120_000)
    await cleanup(payload)
    await payload.destroy()
  })

  for (const locale of LOCALES)
    for (const viewport of Object.values(WIDTHS))
      for (const row of SIGNED_OUT)
        test(`${row.name} keeps the site header, main and footer (${locale} ${viewport.width})`, async ({
          browser,
        }) => {
          await inContext(browser, { viewport }, async (page) => {
            const path = row.open === 'article' ? articles[locale] : row.open(locale)
            const response = await page.goto(path)
            await expectFrame(page, locale, row, response!.status())
          })
        })

  for (const role of ROLES)
    for (const locale of LOCALES)
      for (const viewport of Object.values(WIDTHS))
        for (const row of SIGNED_IN)
          test(`${row.name} keeps the site header, main and footer (signed in as ${role}, ${locale} ${viewport.width})`, async ({
            browser,
          }) => {
            await inContext(browser, { viewport, state: states[role] }, async (page) => {
              const path = row.open === 'article' ? articles[locale] : row.open(locale)
              const response = await page.goto(path)
              await expectFrame(page, locale, { ...row, status: 200 }, response!.status())
            })
          })

  for (const locale of LOCALES)
    for (const viewport of Object.values(WIDTHS))
      test(`the site header menu signs out (${locale} ${viewport.width})`, async ({ browser }) => {
        const header = MESSAGES[locale].Header
        await inContext(browser, { viewport }, async (page) => {
          await login({
            page,
            user: { email: emails.fellow, password: PASSWORD },
            next: `/${locale}/contact`,
          })
          await page
            .locator('header.site-header')
            .getByRole('button', { name: new RegExp(`^${header.account}, `) })
            .click()
          await Promise.all([
            page.waitForEvent('load'),
            page.getByRole('menuitem', { name: header.signOut }).click(),
          ])
          await expect(
            page.locator('header.site-header').getByRole('button', {
              name: new RegExp(`^${header.account}, `),
            }),
          ).toHaveCount(0)
          expect(new URL(page.url()).pathname).toBe(`/${locale}/contact`)
          expect((await page.context().cookies()).some((c) => c.name === 'payload-token')).toBe(
            false,
          )
        })
      })

  for (const locale of LOCALES)
    test(`the article list fits a phone, also with an unbroken title (${locale})`, async ({
      browser,
    }) => {
      await inContext(browser, { viewport: WIDTHS.phone }, async (page) => {
        await page.goto(`/${locale}/articles`)
        const title = page.locator('main a[data-post] h3').first()
        await expect(title).toBeVisible()
        const word = locale === 'ar' ? 'العربية' : 'Unbroken'
        const overflow = await title.evaluate((heading, longTitle) => {
          const root = document.documentElement
          const asPublished = root.scrollWidth - root.clientWidth
          heading.textContent = longTitle
          return { asPublished, unbroken: root.scrollWidth - root.clientWidth }
        }, word.repeat(40))
        expect(overflow).toEqual({ asPublished: 0, unbroken: 0 })
      })
    })

  for (const locale of LOCALES)
    for (const viewport of Object.values(WIDTHS))
      test(`the article reader holds a body image that failed to load (${locale} ${viewport.width})`, async ({
        browser,
      }) => {
        await inContext(browser, { viewport }, async (page) => {
          await page.goto(articles[locale])
          // React drops a node it did not render when the page hydrates after
          // the node was added (error #418). TextSize sets --reading-scale on
          // the text in an effect, so the property shows that hydration is done.
          await expect(page.locator('#article-text')).toHaveAttribute('style', /--reading-scale/)
          await page.locator('#article-text').evaluate((text) => {
            text.insertAdjacentHTML(
              'beforeend',
              '<div class="article-prose" id="e2e-broken"><picture><img src="/e2e-missing.png" width="1414" height="966" alt="A figure that never loads"></picture></div>',
            )
          })
          const image = page.locator('#e2e-broken img')
          await expect(image).toHaveJSProperty('complete', true)
          const edges = await image.evaluate((img) => {
            const box = img.getBoundingClientRect()
            return {
              left: box.left,
              pastRight: box.right - document.documentElement.clientWidth,
            }
          })
          expect(edges.left).toBeGreaterThanOrEqual(0)
          expect(edges.pastRight).toBeLessThanOrEqual(0)
        })
      })

  for (const locale of LOCALES)
    for (const viewport of Object.values(WIDTHS))
      test(`the article reader wraps an unbroken title (${locale} ${viewport.width})`, async ({
        browser,
      }) => {
        await inContext(browser, { viewport }, async (page) => {
          await page.goto(articles[locale])
          const title = page.getByRole('heading', { level: 1 })
          await expect(title).toBeVisible()
          const word = locale === 'ar' ? 'العربية' : 'Unbroken'
          const metrics = await title.evaluate(async (heading, longTitle) => {
            await document.fonts.ready
            const page = document.documentElement
            const originalOverflow = page.scrollWidth - page.clientWidth
            heading.textContent = longTitle
            const range = document.createRange()
            range.selectNodeContents(heading)
            const lines = Array.from(range.getClientRects())
            const bounds = heading.getBoundingClientRect()
            return {
              wrapped: lines.length > 1,
              headingFits: lines.every(
                (line) => line.left >= bounds.left - 1 && line.right <= bounds.right + 1,
              ),
              pageOverflowDelta: page.scrollWidth - page.clientWidth - originalOverflow,
            }
          }, word.repeat(40))
          expect(metrics.wrapped).toBe(true)
          expect(metrics.headingFits).toBe(true)
          expect(metrics.pageOverflowDelta).toBeLessThanOrEqual(1)
        })
      })
})
