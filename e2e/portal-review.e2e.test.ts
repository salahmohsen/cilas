import { expect, test, type Browser, type Locator, type Page } from '@playwright/test'
import { createTranslator } from 'next-intl'
import { getPayload, type Payload } from 'payload'

import config from '../src/payload.config.js'
import { formatsOf } from '../src/i18n/formats'
import { reviewEmailUrl } from '../src/lib/review-mail'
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
import { axeOver, gotoLive, known } from '../testing/portal-e2e.test-utils'
import { reviewWorld, type ReviewWorld } from '../testing/review.fixture'

type Reader = 'admin' | 'fellow' | 'student'
type Viewport = (typeof WIDTHS)[keyof typeof WIDTHS]
type Setup = { world: ReviewWorld; states: Record<Reader, StorageState> }
type Collection = 'articles' | 'courses' | 'publications'

const READERS: Reader[] = ['admin', 'fellow', 'student']
const UNDO_MS = 1500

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

const reviewPath = (locale: Locale, doc?: { collection: Collection; id: number }) =>
  doc ? `/${locale}/spaces/review/${doc.collection}/${doc.id}` : `/${locale}/spaces/review`

const keyOf = (collection: Collection, id: number) => `review:${collection}:${id}`
const linkOf = (page: Page, collection: Collection, id: number) =>
  page.locator(`[data-review-link="${keyOf(collection, id)}"]`)
const rowOf = (page: Page, collection: Collection, id: number) =>
  page.locator('[data-review-list] > li').filter({ has: linkOf(page, collection, id) })
const move = (page: Page, which: string) => page.locator(`[data-review-move="${which}"]`)
const committed = (page: Page, collection: Collection, id: number) =>
  page.waitForResponse(
    (response) =>
      response.url().includes(`/api/${collection}/${id}/review`) &&
      response.request().method() === 'POST',
  )
const ringOf = (row: Locator) => row.locator('[data-undo-ms]')

const storedState = async (collection: Collection, id: number) => {
  const doc = await payload.findByID({ collection, id, depth: 0, overrideAccess: true })
  return doc as unknown as { _status?: string; tier?: string; review?: { status?: string } }
}

// WARNING: keep this script a string: tsx wraps a named inner function in `__name`, which the page lacks. Set `__live` last, so a broken script fails `heard` instead of leaving it empty.
const announcements = (page: Page) =>
  page.addInitScript({
    content: `(() => {
      const log = []
      const last = new WeakMap()
      const record = () => {
        for (const node of document.querySelectorAll('[role="status"], [aria-live]')) {
          const text = node.textContent?.trim() ?? ''
          if (text && last.get(node) !== text) log.push({ at: performance.now(), text })
          last.set(node, text)
        }
      }
      new MutationObserver(record).observe(document, {
        childList: true,
        subtree: true,
        characterData: true,
      })
      window.__live = log
    })()`,
  })

const heard = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as { __live: { at: number; text: string }[] }).__live.slice(),
  )

test.describe('To review', () => {
  test.describe.configure({ mode: 'serial', timeout: 300_000 })

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(900_000)
    baseURL = test.info().project.use.baseURL
    payload = await getPayload({ config, key: uniq('portal-review') })
    spaces = await holdSpacesMode(payload)
    await spaces.set('on')
    for (const locale of LOCALES)
      for (const viewport of Object.values(WIDTHS)) {
        const world = await reviewWorld(payload, { queue: 6 })
        const accounts: Record<Reader, PortalAccount> = {
          admin: world.accounts.admin,
          fellow: world.accounts.fellow,
          student: world.accounts.student,
        }
        const states = {} as Record<Reader, StorageState>
        setups.set(worldKey(locale, viewport), { world, states })
        for (const reader of READERS) {
          const context = await browser.newContext({ baseURL })
          try {
            await login({
              page: await context.newPage(),
              user: accounts[reader],
              next: '/en/spaces',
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
      const results = await Promise.allSettled(
        [...setups.values()].map(({ world }) => world.cleanup()),
      )
      const failures = results.flatMap((result) =>
        result.status === 'rejected' ? [result.reason] : [],
      )
      if (failures.length > 0)
        throw new AggregateError(failures, 'Some review worlds did not clean up')
    } finally {
      await spaces.release()
    }
  })

  for (const locale of LOCALES)
    for (const viewport of Object.values(WIDTHS)) {
      const at = `${locale} ${viewport.width}`
      const phone = viewport.width < 700
      const t = translator(locale)
      const setup = () => setups.get(worldKey(locale, viewport))!
      const inContext = (
        browser: Browser,
        reader: Reader,
        run: (page: Page) => Promise<void>,
        options: { colorScheme?: 'light' | 'dark' } = {},
      ) =>
        inContextAt(browser, { baseURL, viewport, state: setup().states[reader], ...options }, run)
      const article = (n: number) => ({
        collection: 'articles' as const,
        id: setup().world.queue[n]!.id,
      })
      const course = () => ({ collection: 'courses' as const, id: setup().world.course.id })
      const submitted = () => ({
        collection: 'articles' as const,
        id: setup().world.articles.submitted.id,
      })
      const open = async (page: Page, doc?: { collection: Collection; id: number }) => {
        await gotoLive(page, reviewPath(locale, doc))
        await expect(page.locator('[data-review-heading]')).toHaveText(t('review.title'))
      }

      const undoDecision = async (page: Page, row: Locator) => {
        if (phone)
          await page
            .getByRole('region', { name: new RegExp(`^${MESSAGES[locale].Notifications.label}`) })
            .getByRole('button', { name: t('pending.undo'), exact: true })
            .first()
            .click()
        else await row.getByRole('button', { name: t('pending.undo'), exact: true }).click()
      }

      test.describe(`To review (${at})`, () => {
        test(`the build's undo window is 1500 ms (${at})`, async ({ browser }) => {
          const doc = article(4)
          await inContext(browser, 'admin', async (page) => {
            await open(page, doc)
            await move(page, 'approve').click()
            const ring = ringOf(rowOf(page, doc.collection, doc.id))
            await expect(ring).toHaveAttribute('data-undo-ms', String(UNDO_MS))
            await undoDecision(page, rowOf(page, doc.collection, doc.id))
            await expect(rowOf(page, doc.collection, doc.id)).not.toHaveAttribute('aria-busy')
          })
        })

        test(`a course approval needs a cycle, and the link to the full course returns to the row (${at})`, async ({
          browser,
        }) => {
          const doc = course()
          await inContext(browser, 'admin', async (page) => {
            await open(page, doc)
            await move(page, 'approve').click()
            await expect(page.getByText(t('review.errors.cycle'))).toBeVisible()
            await expect(
              page.getByRole('combobox', { name: t('review.actions.cycle'), exact: true }),
            ).toBeFocused()
            const full = page.getByRole('link', {
              name: t('review.readFull.courses'),
              exact: true,
            })
            await full.click()
            await page.waitForURL(`**/${locale}/spaces/courses/${doc.id}?from=**`)
            await expect(page.locator('[data-review-banner]')).toBeVisible()
            await page.locator('[data-document-back]').click()
            await page.waitForURL(`**${reviewPath(locale, doc)}`)
          })
        })

        test(`the history shows open with its rows (${at})`, async ({ browser }) => {
          await inContext(browser, 'admin', async (page) => {
            await open(page, course())
            const history = page.locator('[data-review-history]')
            await expect(history).toHaveAttribute('open', '')
            expect(await history.locator('li').count()).toBeGreaterThan(0)
          })
        })

        test(`Publish as starts at the requested tier (${at})`, async ({ browser }) => {
          await inContext(browser, 'admin', async (page) => {
            await open(page, submitted())
            await expect(
              page.getByRole('combobox', { name: t('review.actions.publishAs'), exact: true }),
            ).toContainText(t('document.option.requested_tier.community'))
          })
        })

        test(`users and fellows get not found (${at})`, async ({ browser }) => {
          await inContext(browser, 'admin', async (page) => {
            for (const path of [
              `/${locale}/spaces/review/users/1`,
              `/${locale}/spaces/review/articles/abc`,
              `/${locale}/spaces/review/articles/99999999999`,
            ])
              expect((await page.goto(path))?.status(), path).toBe(404)
          })
          await inContext(browser, 'fellow', async (page) => {
            expect((await page.goto(reviewPath(locale)))?.status()).toBe(404)
            expect((await page.goto(reviewPath(locale, submitted())))?.status()).toBe(404)
          })
          await inContext(browser, 'student', async (page) => {
            expect((await page.goto(reviewPath(locale)))?.status()).toBe(404)
          })
        })

        test(`the list is server-rendered and each row has one link (${at})`, async ({
          browser,
        }) => {
          await inContext(browser, 'admin', async (page) => {
            const html = await (await page.request.get(reviewPath(locale))).text()
            expect(html).toContain('data-review-list')
            await open(page)
            const rows = page.locator('[data-review-list] > li')
            expect(await rows.count()).toBeGreaterThanOrEqual(5)
            for (const row of await rows.all()) await expect(row.locator('a')).toHaveCount(1)
          })
        })

        test(`ask for changes needs a note, then decides (${at})`, async ({ browser }) => {
          const doc = submitted()
          await inContext(browser, 'admin', async (page) => {
            await open(page, doc)
            await move(page, 'changes').click()
            const note = page.getByRole('textbox', { name: t('review.actions.note') })
            await expect(
              page.getByRole('alert').filter({ hasText: t('review.errors.note') }),
            ).toBeVisible()
            await expect(note).toBeFocused()
            await expect(note).toHaveAttribute('aria-invalid', 'true')
            await expect(rowOf(page, doc.collection, doc.id)).not.toHaveAttribute('aria-busy')
            await note.fill('Please add a source.')
            const sent = committed(page, doc.collection, doc.id)
            await move(page, 'changes').click()
            expect((await sent).ok()).toBe(true)
            await expect
              .poll(async () => (await storedState(doc.collection, doc.id)).review?.status)
              .toBe('changes_requested')
          })
        })

        test(`approve a course with cycle and tier, undo, approve again and let the timer end (${at})`, async ({
          browser,
        }) => {
          const doc = course()
          const { world } = setup()
          await inContext(browser, 'admin', async (page) => {
            await open(page, doc)
            await page
              .getByRole('combobox', { name: t('review.actions.cycle'), exact: true })
              .click()
            await page.getByRole('option', { name: world.cycle.title, exact: true }).click()
            await page
              .getByRole('combobox', { name: t('review.actions.tier'), exact: true })
              .click()
            await page
              .getByRole('option', {
                name: t('document.option.requested_tier.community'),
                exact: true,
              })
              .click()
            const row = rowOf(page, doc.collection, doc.id)
            await page.locator('[data-review-move="approve"]').click()
            await expect(row).toHaveAttribute('aria-busy', 'true')
            await expect(
              page.getByText(t('pending.approving', { n: Math.ceil(UNDO_MS / 1000) })).first(),
            ).toBeVisible()
            await page.waitForURL((url) => !url.pathname.endsWith(reviewPath(locale, doc)))
            if (!phone) {
              const focusedKey = () =>
                page.evaluate(() => document.activeElement?.getAttribute('data-review-link') ?? '')
              await expect.poll(focusedKey).toMatch(/^review:/)
              expect(await focusedKey()).not.toBe(keyOf(doc.collection, doc.id))
            }
            await undoDecision(page, row)
            await expect(row).not.toHaveAttribute('aria-busy')
            await page.waitForURL(`**${reviewPath(locale, doc)}`)
            if (!phone) await expect(linkOf(page, doc.collection, doc.id)).toBeFocused()
            await expect(linkOf(page, doc.collection, doc.id)).toHaveAttribute(
              'aria-current',
              'true',
            )
            await expect(
              page.getByRole('combobox', { name: t('review.actions.cycle'), exact: true }),
            ).toContainText(world.cycle.title)
            await expect(
              page.getByRole('combobox', { name: t('review.actions.tier'), exact: true }),
            ).toContainText(t('document.option.requested_tier.community'))
            const sent = committed(page, doc.collection, doc.id)
            await page.locator('[data-review-move="approve"]').click()
            expect((await sent).ok()).toBe(true)
            await expect(row).toHaveCount(0)
            await expect
              .poll(async () => (await storedState(doc.collection, doc.id))._status)
              .toBe('published')
            expect((await storedState(doc.collection, doc.id)).tier).toBe('community')
          })
        })

        test(`an owner's email link opens the portal page, and an admin's opens To review (${at})`, async ({
          browser,
        }) => {
          const { world } = setup()
          const doc = course()
          const owner = { id: world.accounts.fellow.id, email: world.accounts.fellow.email, locale }
          const path = new URL(
            reviewEmailUrl(owner, {
              collection: 'courses',
              id: doc.id,
              viewer: 'owner',
              waiting: false,
            }),
          ).pathname
          expect(path).toBe(`/${locale}/spaces/courses/${doc.id}`)
          await inContext(browser, 'fellow', async (page) => {
            await gotoLive(page, path)
            await expect(page.locator('main > #main')).toBeAttached()
            await expect(page.locator('[data-review-banner] [data-status-badge]')).toHaveText([
              t('status.published'),
            ])
          })
          const waiting = world.articles.removalRequest
          const admin = {
            id: world.accounts.admin.id,
            email: world.accounts.admin.email,
            locale,
          }
          const adminPath = new URL(
            reviewEmailUrl(admin, {
              collection: 'articles',
              id: waiting.id,
              viewer: 'admin',
              waiting: true,
            }),
          ).pathname
          expect(adminPath).toBe(reviewPath(locale, { collection: 'articles', id: waiting.id }))
          await inContext(browser, 'admin', async (page) => {
            await gotoLive(page, adminPath)
            await expect(page.locator('[data-review-heading]')).toHaveText(t('review.title'))
            await expect(linkOf(page, 'articles', waiting.id)).toHaveAttribute(
              'aria-current',
              'true',
            )
          })
        })

        test(`the toast text and the count arrive in the accessibility event log (${at})`, async ({
          browser,
        }) => {
          const doc = article(0)
          await inContext(browser, 'admin', async (page) => {
            await announcements(page)
            await open(page, doc)
            const before = await page.locator('[data-review-list] > li').count()
            await move(page, 'approve').click()
            const toast = t('pending.approving', { n: Math.ceil(UNDO_MS / 1000) })
            const left = t('review.left', { n: before - 1 })
            await expect
              .poll(async () => (await heard(page)).map((entry) => entry.text))
              .toContain(left)
            const log = await heard(page)
            const toastAt = log.find((entry) => entry.text.includes(toast))
            const leftAt = log.find((entry) => entry.text === left)
            expect(toastAt, JSON.stringify(log)).toBeDefined()
            expect(leftAt!.at - toastAt!.at).toBeGreaterThanOrEqual(450)
            await undoDecision(page, rowOf(page, doc.collection, doc.id))
          })
        })

        if (phone)
          test(`on a phone, tabbing through the pane keeps focus visible above the bars (${at})`, async ({
            browser,
          }) => {
            const first = article(4)
            const second = article(5)
            await inContext(browser, 'admin', async (page) => {
              await page.emulateMedia({ reducedMotion: 'reduce' })
              await open(page, first)
              await move(page, 'approve').click()
              await page.waitForURL((url) => !url.pathname.endsWith(reviewPath(locale, first)))
              await move(page, 'approve').click()
              await page.waitForURL(
                (url) =>
                  !url.pathname.endsWith(reviewPath(locale, first)) &&
                  !url.pathname.endsWith(reviewPath(locale, second)),
              )
              const undoBar = page.locator('[data-pending-bar]')
              const sticky = page.locator('[data-review-actions]')
              const bottom = page.getByRole('navigation', {
                name: MESSAGES[locale].Portal.nav.label,
                exact: true,
              })
              await expect(undoBar).toBeVisible()
              await expect(sticky).toBeVisible()
              await expect(bottom).toBeVisible()
              const tops = async () => {
                const boxes = await Promise.all(
                  [undoBar, sticky, bottom].map((bar) => bar.boundingBox()),
                )
                return Math.min(...boxes.map((box) => box!.y))
              }
              const stickyTop = (await sticky.boundingBox())!.y
              for (let i = 0; i < 40; i++) {
                await page.keyboard.press('Tab')
                const probe = await page.evaluate((navLabel) => {
                  const el = document.activeElement
                  if (!el || el === document.body) return null
                  const box = el.getBoundingClientRect()
                  return {
                    bottom: box.bottom,
                    inActions: Boolean(el.closest('[data-review-actions]')),
                    inBars: Boolean(
                      el.closest(`[data-pending-bar], nav[aria-label="${navLabel}"]`),
                    ),
                  }
                }, MESSAGES[locale].Portal.nav.label)
                if (!probe || probe.inBars) continue
                if (probe.inActions) {
                  expect(probe.bottom).toBeLessThanOrEqual(
                    Math.min((await undoBar.boundingBox())!.y, (await bottom.boundingBox())!.y) + 1,
                  )
                } else {
                  expect(probe.bottom).toBeLessThanOrEqual(stickyTop + 1)
                  expect(probe.bottom).toBeLessThanOrEqual((await tops()) + 1)
                }
              }
              await undoBar.getByRole('button', { name: t('pending.bar.undoAll') }).click()
              await expect(undoBar).toHaveCount(0)
            })
          })

        test(`reload during the window decides the item (${at})`, async ({ browser }) => {
          const doc = article(1)
          const { world } = setup()
          await inContext(browser, 'admin', async (page) => {
            await open(page, doc)
            await move(page, 'approve').click()
            await expect(rowOf(page, doc.collection, doc.id)).toHaveAttribute('aria-busy', 'true')
            await page.reload()
          })
          await expect
            .poll(async () => (await storedState(doc.collection, doc.id))._status)
            .toBe('published')
          await expect
            .poll(async () => {
              const { docs } = await payload.find({
                collection: 'notifications',
                where: {
                  and: [
                    { recipient: { equals: world.accounts.student.id } },
                    { link: { contains: `/articles/${doc.id}` } },
                  ],
                },
                depth: 0,
                limit: 1,
                overrideAccess: true,
              })
              return docs.length
            })
            .toBe(1)
        })

        test(`switching tab during the window commits (${at})`, async ({ browser }) => {
          const doc = article(2)
          await inContext(browser, 'admin', async (page) => {
            await open(page, doc)
            const requested = page.waitForRequest(
              (request) =>
                request.url().includes(`/api/articles/${doc.id}/review`) &&
                request.method() === 'POST',
            )
            const started = Date.now()
            await move(page, 'approve').click()
            await page.evaluate(() => {
              // oxlint-disable-next-line landmines-testing/no-test-doubles -- headless Chromium does not hide a tab on its own.
              Object.defineProperty(document, 'visibilityState', {
                configurable: true,
                value: 'hidden',
              })
              document.dispatchEvent(new Event('visibilitychange'))
            })
            await requested
            expect(Date.now() - started).toBeLessThan(UNDO_MS)
          })
        })

        if (!phone)
          test(`Sign out during the window commits first (${at})`, async ({ browser }) => {
            const doc = article(3)
            const portal = MESSAGES[locale].Portal
            await inContextAt(browser, { baseURL, viewport }, async (page) => {
              await login({
                page,
                user: setup().world.accounts.admin,
                next: reviewPath(locale, doc),
              })
              const order: string[] = []
              page.on('response', (response) => {
                if (response.url().includes(`/api/articles/${doc.id}/review`)) order.push('review')
              })
              page.on('request', (request) => {
                if (request.url().includes('/api/users/logout')) order.push('logout')
              })
              await open(page, doc)
              await move(page, 'approve').click()
              await page
                .locator('[data-portal-rail]')
                .getByRole('button', { name: new RegExp(`^${portal.account.label}, `) })
                .click()
              await page.getByRole('menuitem', { name: portal.account.signOut }).click()
              await page.waitForURL('**/login**')
              expect(order.indexOf('review')).toBeGreaterThanOrEqual(0)
              expect(order.indexOf('review')).toBeLessThan(order.indexOf('logout'))
            })
            await expect
              .poll(async () => (await storedState(doc.collection, doc.id))._status)
              .toBe('published')
          })

        test(`with reduced motion the ring shows the remaining seconds as text and no arc (${at})`, async ({
          browser,
        }) => {
          const doc = article(4)
          await inContext(browser, 'admin', async (page) => {
            await page.emulateMedia({ reducedMotion: 'reduce' })
            await open(page, doc)
            await move(page, 'approve').click()
            const row = rowOf(page, doc.collection, doc.id)
            const ring = ringOf(row)
            await expect(ring).toHaveText(/^\p{Nd}+$/u)
            await expect(ring.locator('svg')).toHaveCount(0)
            await undoDecision(page, row)
          })
        })

        if (!phone)
          test(`a decision made on the list route moves focus to the next row (${at})`, async ({
            browser,
          }) => {
            await inContext(browser, 'admin', async (page) => {
              await open(page)
              const title = page.locator('[data-review-pane-title]')
              await expect(title).toBeVisible()
              const key = await page
                .locator('[data-review-list] [aria-current="true"]')
                .getAttribute('data-review-link')
              const doc = {
                collection: key!.split(':')[1] as Collection,
                id: Number(key!.split(':')[2]),
              }
              const first = page.locator('[data-review-actions] [data-review-move]').first()
              await first.click()
              await page.waitForURL((url) => !url.pathname.endsWith('/spaces/review'))
              const focusedKey = () =>
                page.evaluate(() => document.activeElement?.getAttribute('data-review-link') ?? '')
              await expect.poll(focusedKey).toMatch(/^review:/)
              expect(await focusedKey()).not.toBe(key)
              await undoDecision(page, rowOf(page, doc.collection, doc.id))
              await expect(rowOf(page, doc.collection, doc.id)).not.toHaveAttribute('aria-busy')
            })
          })

        test(`Undo all brings two items back and focuses the first (${at})`, async ({
          browser,
        }) => {
          const first = article(4)
          const second = article(5)
          await inContext(browser, 'admin', async (page) => {
            await open(page, first)
            await move(page, 'approve').click()
            await expect(rowOf(page, first.collection, first.id)).toHaveAttribute(
              'aria-busy',
              'true',
            )
            await page.waitForURL(`**${reviewPath(locale, second)}`)
            await move(page, 'approve').click()
            const bar = page.locator('[data-pending-bar]')
            await expect(bar).toBeVisible()
            await bar.getByRole('button', { name: t('pending.bar.undoAll') }).click()
            await expect(bar).toHaveCount(0)
            for (const doc of [first, second]) {
              await expect(rowOf(page, doc.collection, doc.id)).toHaveCount(1)
              await expect(rowOf(page, doc.collection, doc.id)).not.toHaveAttribute('aria-busy')
              expect((await storedState(doc.collection, doc.id)).review?.status).toBe('submitted')
            }
            if (!phone) await expect(linkOf(page, first.collection, first.id)).toBeFocused()
          })
        })

        test(`axe finds no violation on either route shape, and a keyboard walk decides and undoes (${at})`, async ({
          browser,
        }) => {
          const doc = article(5)
          await inContext(browser, 'admin', async (page) => {
            await page.emulateMedia({ reducedMotion: 'reduce' })
            for (const path of [reviewPath(locale), reviewPath(locale, doc)]) {
              await gotoLive(page, path)
              await expect(page.locator('[data-review-heading]')).toBeAttached()
              expect(
                await axeOver(page, known(path, 'admin', locale, viewport.width)),
                path,
              ).toEqual({})
            }
            await gotoLive(page, reviewPath(locale))
            const key = keyOf(doc.collection, doc.id)
            const reach = async (reached: () => Promise<boolean>) => {
              for (let i = 0; i < 200; i++) {
                if (await reached()) return
                await page.keyboard.press('Tab')
              }
              throw new Error('Tab never reached the target')
            }
            const focusedIs = (locator: Locator) => () =>
              locator.evaluate((el) => el === document.activeElement).catch(() => false)
            if (phone) await linkOf(page, doc.collection, doc.id).focus()
            else
              await reach(() =>
                page.evaluate(
                  (wanted) => document.activeElement?.getAttribute('data-review-link') === wanted,
                  key,
                ),
              )
            await page.keyboard.press('Enter')
            await page.waitForURL(`**${reviewPath(locale, doc)}`)
            const publishAs = page.getByRole('combobox', {
              name: t('review.actions.publishAs'),
              exact: true,
            })
            await reach(focusedIs(publishAs))
            const option = (tier: 'community' | 'public') =>
              page.getByRole('option', {
                name: t(`document.option.requested_tier.${tier}`),
                exact: true,
              })
            await page.keyboard.press('Enter')
            await expect(option('public')).toBeFocused()
            await page.keyboard.press('ArrowUp')
            await expect(option('community')).toBeFocused()
            await page.keyboard.press('Enter')
            await expect(publishAs).toContainText(t('document.option.requested_tier.community'))
            await reach(focusedIs(move(page, 'approve')))
            await page.keyboard.press('Enter')
            const row = rowOf(page, doc.collection, doc.id)
            await expect(row).toHaveAttribute('aria-busy', 'true')
            if (phone) await undoDecision(page, row)
            else {
              await row.getByRole('button', { name: t('pending.undo'), exact: true }).focus()
              await page.keyboard.press('Escape')
            }
            await expect(row).not.toHaveAttribute('aria-busy')
          })
        })

        if (phone)
          test(`a modal from another route pauses the item (${at})`, async ({ browser }) => {
            const doc = article(4)
            const portal = MESSAGES[locale].Portal
            await inContext(browser, 'admin', async (page) => {
              let early = false
              let sheetOpen = false
              const isCommit = (request: { url(): string; method(): string }) =>
                request.url().includes(`/api/articles/${doc.id}/review`) &&
                request.method() === 'POST'
              await open(page, doc)
              const nav = page.getByRole('navigation', { name: portal.nav.label, exact: true })
              const sheet = page.getByRole('dialog', { name: portal.nav.more, exact: true })
              const sent = page.waitForRequest(isCommit, { timeout: 15_000 })
              page.on('request', (request) => {
                if (isCommit(request) && !early) early = !sheetOpen
              })
              await move(page, 'approve').click()
              await nav.getByRole('link', { name: portal.nav.home, exact: true }).click()
              await nav.getByRole('button', { name: portal.nav.more, exact: true }).click()
              await expect(sheet).toBeVisible()
              sheetOpen = true
              expect(early, 'the commit left before the sheet opened').toBe(false)
              await expect(page.waitForRequest(isCommit, { timeout: 2000 })).rejects.toThrow()
              await page.keyboard.press('Escape')
              await expect(sheet).toHaveCount(0)
              await sent
            })
          })
      })
    }
})
