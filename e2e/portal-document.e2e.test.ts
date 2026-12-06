import { expect, test, type Browser, type Page } from '@playwright/test'
import { createTranslator } from 'next-intl'
import { getPayload, type Payload } from 'payload'

import config from '../src/payload.config.js'
import { formatsOf } from '../src/i18n/formats'
import { login } from '../testing/login.test-utils'
import { uniq } from '../testing/payload.fixture'
import {
  holdSpacesMode,
  inContext as inContextAt,
  LOCALES,
  MESSAGES,
  WIDTHS,
  type Locale,
  type PortalAccount,
  type StorageState,
} from '../testing/portal.fixture'
import { axeOver, gotoLive, gotoSettled, known, landed } from '../testing/portal-e2e.test-utils'
import { reviewWorld, type ReviewWorld } from '../testing/review.fixture'

type Reader = 'student' | 'fellow' | 'stranger' | 'admin'
type Viewport = (typeof WIDTHS)[keyof typeof WIDTHS]
type Setup = { world: ReviewWorld; states: Record<Reader, StorageState> }

const READERS: Reader[] = ['student', 'fellow', 'stranger', 'admin']
const ROLE_OF = {
  student: 'student',
  fellow: 'fellow',
  stranger: 'student',
  admin: 'admin',
} as const

let payload: Payload
let spaces: Awaited<ReturnType<typeof holdSpacesMode>>
let baseURL: string | undefined
const setups = new Map<string, Setup>()

const worldKey = (locale: Locale, viewport: Viewport) => `${locale} ${viewport.width}`

const translator = (locale: Locale) =>
  createTranslator({
    locale,
    messages: MESSAGES[locale],
    namespace: 'Portal',
    formats: formatsOf(locale),
  })

const articlePath = (locale: Locale, id: number, query = '') =>
  `/${locale}/tower/articles/${id}${query}`
const coursePath = (locale: Locale, id: number) => `/${locale}/tower/courses/${id}`

const banner = (page: Page) => page.locator('[data-review-banner]')
const badges = (page: Page) => banner(page).locator('[data-status-badge]')
const history = (page: Page) => page.locator('[data-review-history]')

test.describe('portal document pages', () => {
  test.describe.configure({ mode: 'serial', timeout: 300_000 })

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(900_000)
    baseURL = test.info().project.use.baseURL
    payload = await getPayload({ config, key: uniq('portal-document') })
    spaces = await holdSpacesMode(payload)
    await spaces.set('on')
    for (const locale of LOCALES)
      for (const viewport of Object.values(WIDTHS)) {
        const world = await reviewWorld(payload)
        const accounts: Record<Reader, PortalAccount> = {
          student: world.accounts.student,
          fellow: world.accounts.fellow,
          stranger: world.accounts.stranger,
          admin: world.accounts.admin,
        }
        const states = {} as Record<Reader, StorageState>
        setups.set(worldKey(locale, viewport), { world, states })
        for (const reader of READERS) {
          const context = await browser.newContext({ baseURL })
          try {
            await login({
              page: await context.newPage(),
              user: accounts[reader],
              next: '/en/tower',
            })
            states[reader] = await context.storageState()
          } finally {
            await context.close()
          }
        }
      }
  })

  test.afterAll(async () => {
    try {
      for (const { world } of setups.values()) await world.cleanup()
    } finally {
      await spaces.release()
    }
  })

  for (const locale of LOCALES)
    for (const viewport of Object.values(WIDTHS)) {
      const at = `${locale} ${viewport.width}`
      const t = translator(locale)
      const setup = () => setups.get(worldKey(locale, viewport))!
      const inContext = (
        browser: Browser,
        reader: Reader,
        run: (page: Page) => Promise<void>,
        options: { colorScheme?: 'light' | 'dark' } = {},
      ) =>
        inContextAt(browser, { baseURL, viewport, state: setup().states[reader], ...options }, run)

      test.describe(`document pages (${at})`, () => {
        test(`the list row opens the side panel, and its Open goes to the portal page (${at})`, async ({
          browser,
        }) => {
          const { world } = setup()
          const id = world.articles.unsentEdits.id
          await inContext(browser, 'student', async (page) => {
            await gotoSettled(page, `/${locale}/tower/articles`)
            const link = page.locator(`a[data-row-title][href="${articlePath(locale, id)}"]`)
            await expect(link).toHaveCount(1)
            await link.click()
            await page
              .locator('[data-side-panel], [role="dialog"]')
              .getByRole('link', { name: t('lists.panel.open'), exact: true })
              .click()
            await landed(page, `**${articlePath(locale, id)}`)
            await expect(banner(page)).toBeVisible()
            await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
          })
        })

        test(`a fellow reads a submitted course, with no apply control (${at})`, async ({
          browser,
        }) => {
          const { world } = setup()
          await inContext(browser, 'fellow', async (page) => {
            await page.goto(coursePath(locale, world.course.id))
            await expect(badges(page)).toHaveText([t('status.submitted')])
            await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
            await expect(page.locator('main a[href*="/apply"]')).toHaveCount(0)
            await expect(history(page)).toBeVisible()
          })
        })

        test(`another member, a student on a course and a made-up id get not found (${at})`, async ({
          browser,
        }) => {
          const { world } = setup()
          await inContext(browser, 'stranger', async (page) => {
            const response = await page.goto(articlePath(locale, world.articles.submitted.id))
            expect(response?.status()).toBe(404)
          })
          await inContext(browser, 'student', async (page) => {
            const course = await page.goto(coursePath(locale, world.course.id))
            expect(course?.status()).toBe(404)
            const made = await page.goto(`/${locale}/tower/articles/new`)
            expect(made?.status()).toBe(404)
            const letters = await page.goto(`/${locale}/tower/courses/abc`)
            expect(letters?.status()).toBe(404)
          })
        })

        test(`an admin opens the page, the back link returns to the review row, and an owner has none (${at})`, async ({
          browser,
        }) => {
          const { world } = setup()
          const id = world.articles.submitted.id
          const back = (page: Page) => page.locator('[data-document-back]')
          await inContext(browser, 'admin', async (page) => {
            await page.goto(articlePath(locale, id, `?from=review:articles:${id}`))
            await expect(back(page)).toHaveAttribute(
              'href',
              `/${locale}/tower/inbox?item=articles:${id}`,
            )
            await expect(history(page)).toHaveAttribute('open', '')
            const transform = await back(page)
              .locator('svg')
              .evaluate((svg) => getComputedStyle(svg).transform)
            if (locale === 'ar') expect(transform).not.toBe('none')
            else expect(transform).toBe('none')
            await page.goto(articlePath(locale, id, '?from=review:articles:abc'))
            await expect(back(page)).toHaveCount(0)
            await page.goto(articlePath(locale, id, '?from=https://evil.test'))
            await expect(back(page)).toHaveCount(0)
          })
          await inContext(browser, 'student', async (page) => {
            await page.goto(articlePath(locale, id, `?from=review:articles:${id}`))
            await expect(banner(page)).toBeVisible()
            await expect(back(page)).toHaveCount(0)
          })
        })

        test(`Edit opens the admin editor (${at})`, async ({ browser }) => {
          const { world } = setup()
          const id = world.articles.unsentEdits.id
          await inContext(browser, 'student', async (page) => {
            await page.goto(articlePath(locale, id))
            const edit = page.getByRole('link', { name: t('document.edit'), exact: true })
            await expect(edit).toHaveAttribute('href', `/admin/collections/articles/${id}`)
            await edit.click()
            await page.waitForURL(`**/admin/collections/articles/${id}**`)
          })
        })

        test(`each page logs no console error and no hydration error (${at})`, async ({
          browser,
        }) => {
          const { world } = setup()
          for (const [reader, path] of [
            ['student', articlePath(locale, world.articles.removalRequest.id)],
            ['fellow', coursePath(locale, world.course.id)],
            ['admin', articlePath(locale, world.articles.editsInReview.id)],
          ] as const)
            await inContext(browser, reader, async (page) => {
              const errors: string[] = []
              page.on('console', (message) => {
                if (message.type() === 'error') errors.push(message.text())
              })
              page.on('pageerror', (error) => errors.push(error.message))
              await gotoLive(page, path)
              await expect(banner(page)).toBeVisible()
              expect(errors, `${reader} ${path}`).toEqual([])
            })
        })

        test(`no horizontal scroll and a page that fits (${at})`, async ({ browser }) => {
          const { world } = setup()
          for (const [reader, path] of [
            ['student', articlePath(locale, world.articles.removalRequest.id)],
            ['fellow', coursePath(locale, world.course.id)],
          ] as const)
            await inContext(browser, reader, async (page) => {
              await page.goto(path)
              await expect(banner(page)).toBeVisible()
              expect(
                await page.evaluate(
                  () => document.documentElement.scrollWidth <= window.innerWidth,
                ),
                path,
              ).toBe(true)
            })
        })

        test(`axe finds no violation on each page shape (${at}, light and dark)`, async ({
          browser,
        }) => {
          const { world } = setup()
          for (const [reader, path] of [
            ['student', articlePath(locale, world.articles.removalRequest.id)],
            ['fellow', coursePath(locale, world.course.id)],
            ['admin', articlePath(locale, world.articles.editsInReview.id)],
          ] as const)
            for (const colorScheme of ['light', 'dark'] as const)
              await inContext(
                browser,
                reader,
                async (page) => {
                  await page.emulateMedia({ reducedMotion: 'reduce' })
                  await page.goto(path)
                  await expect(banner(page)).toBeVisible()
                  const allowed = known(path, ROLE_OF[reader], locale, viewport.width)
                  expect(await axeOver(page, allowed), `${reader} ${colorScheme}`).toEqual({})
                },
                { colorScheme },
              )
        })

        test(`a keyboard walk reaches Withdraw changes and presses it (${at})`, async ({
          browser,
        }) => {
          const { world } = setup()
          await inContext(browser, 'student', async (page) => {
            await page.goto(articlePath(locale, world.articles.editsInReview.id))
            await expect(badges(page)).toHaveText([
              t('status.published'),
              t('status.editsInReview'),
            ])
            const withdraw = page.getByRole('button', {
              name: t('document.withdrawChanges'),
              exact: true,
            })
            for (let i = 0; i < 80; i++) {
              await page.keyboard.press('Tab')
              if (await withdraw.evaluate((el) => el === document.activeElement)) break
            }
            await expect(withdraw).toBeFocused()
            await page.keyboard.press('Enter')
            await expect(badges(page)).toHaveText([t('status.published'), t('status.unsentEdits')])
            await expect(
              page.getByRole('button', { name: t('document.discard'), exact: true }),
            ).toBeFocused()
          })
        })

        test(`a submitted article: banner, history, Withdraw (${at})`, async ({ browser }) => {
          const { world } = setup()
          await inContext(browser, 'student', async (page) => {
            await page.goto(articlePath(locale, world.articles.submitted.id))
            await expect(badges(page)).toHaveText([t('status.submitted')])
            await expect(history(page)).not.toHaveAttribute('open', '')
            await history(page).locator('summary').click()
            const rows = await history(page).locator('li').count()
            expect(rows).toBeGreaterThan(0)
            await expect(history(page).locator('summary')).toHaveText(
              t('history.summary', { n: rows }),
            )
            await page.getByRole('button', { name: t('document.withdraw'), exact: true }).click()
            await expect(badges(page)).toHaveText([t('status.draft')])
            await expect(banner(page)).toBeFocused()
          })
        })

        test(`a live article: Discard, then Restore them (${at})`, async ({ browser }) => {
          const { world } = setup()
          await inContext(browser, 'student', async (page) => {
            await page.goto(articlePath(locale, world.articles.unsentEdits.id))
            await expect(badges(page)).toHaveText([t('status.published'), t('status.unsentEdits')])
            await page.getByRole('button', { name: t('document.discard'), exact: true }).click()
            const line = page.locator('[data-restore-line]')
            await expect(line).toContainText(t('document.discarded'))
            await expect
              .poll(() => page.getByText(t('document.discarded')).count())
              .toBeGreaterThan(1)
            await expect(badges(page)).toHaveText([t('status.published')])
            await line.getByRole('button', { name: t('document.restore'), exact: true }).click()
            await expect(badges(page)).toHaveText([t('status.published'), t('status.unsentEdits')])
            await expect(line).toHaveCount(0)
          })
        })

        test(`Request removal, then Withdraw keeps it on the site (${at})`, async ({ browser }) => {
          const { world } = setup()
          await inContext(browser, 'student', async (page) => {
            await page.goto(articlePath(locale, world.articles.unsentEdits.id))
            await page
              .getByRole('button', { name: t('document.requestRemoval'), exact: true })
              .click()
            await expect(badges(page)).toHaveText([
              t('status.published'),
              t('status.removalRequested'),
            ])
            await page.getByRole('button', { name: t('document.withdraw'), exact: true }).click()
            await expect(badges(page)).not.toContainText([t('status.removalRequested')])
            await expect(badges(page).first()).toHaveText(t('status.published'))
            await expect(
              page.getByRole('link', { name: t('document.viewOnSite'), exact: true }),
            ).toBeVisible()
          })
        })
      })
    }
})
