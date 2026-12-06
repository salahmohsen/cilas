import { expect, test, type Browser, type Locator, type Page } from '@playwright/test'
import { createTranslator } from 'next-intl'
import { getPayload, type Payload } from 'payload'

import config from '../src/payload.config.js'
import { formatsOf } from '../src/i18n/formats'
import { reviewEmailUrl } from '../src/lib/review-mail'
import { login } from '../testing/login.test-utils'
import { createTracker, uniq } from '../testing/payload.fixture'
import { trustedWrites } from '../testing/portal-lists.fixture'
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
import { axeOver, gotoLive, known, mailOff } from '../testing/portal-e2e.test-utils'
import { reviewWorld, type ReviewWorld } from '../testing/review.fixture'

type Reader = 'admin' | 'fellow' | 'student'
type Viewport = (typeof WIDTHS)[keyof typeof WIDTHS]
type Setup = { world: ReviewWorld; states: Record<Reader, StorageState> }
type Collection = 'articles' | 'courses' | 'publications'
type Doc = { collection: Collection; id: number }

const READERS: Reader[] = ['admin', 'fellow', 'student']
const UNDO_MS = 5000

let payload: Payload
let spaces: Awaited<ReturnType<typeof holdSpacesMode>>
let baseURL: string | undefined
const setups = new Map<string, Setup>()
const { track, cleanup } = createTracker()

const worldKey = (locale: Locale, viewport: Viewport) => `${locale} ${viewport.width}`

const translator = (locale: Locale) =>
  createTranslator({
    locale,
    messages: MESSAGES[locale],
    namespace: 'Portal',
    formats: formatsOf(locale),
  })

const inboxUrl = (locale: Locale, doc?: Doc) =>
  doc ? `/${locale}/tower/inbox?item=${doc.collection}:${doc.id}` : `/${locale}/tower/inbox`

const keyOf = ({ collection, id }: Doc) => `review:${collection}:${id}`
const rowOf = (page: Page, doc: Doc) => page.locator(`[role="option"][data-value="${keyOf(doc)}"]`)
const decisionOf = (page: Page, doc: Doc) => page.locator(`[data-inbox-decision="${keyOf(doc)}"]`)
const move = (page: Page, which: string) => page.locator(`[data-inbox-move="${which}"]`)
const undoOf = (page: Page) => page.locator('button[aria-keyshortcuts="U"]:visible').first()
const committed = (page: Page, { collection, id }: Doc) =>
  page.waitForResponse(
    (response) =>
      response.url().includes(`/api/${collection}/${id}/review`) &&
      response.request().method() === 'POST',
  )

const storedState = async ({ collection, id }: Doc) => {
  const doc = await payload.findByID({ collection, id, depth: 0, overrideAccess: true })
  return doc as unknown as { _status?: string; tier?: string; review?: { status?: string } }
}

test.describe('portal Inbox: review', () => {
  test.describe.configure({ mode: 'serial', timeout: 300_000 })

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(900_000)
    baseURL = test.info().project.use.baseURL
    payload = await getPayload({ config, key: uniq('portal-inbox') })
    mailOff(payload)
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
      const results = await Promise.allSettled([
        ...(payload ? [cleanup(payload)] : []),
        ...[...setups.values()].map(({ world }) => world.cleanup()),
      ])
      const failures = results.flatMap((result) =>
        result.status === 'rejected' ? [result.reason] : [],
      )
      if (failures.length > 0)
        throw new AggregateError(failures, 'Some review worlds did not clean up')
    } finally {
      await spaces?.release()
    }
  })

  for (const locale of LOCALES)
    for (const viewport of Object.values(WIDTHS)) {
      const at = `${locale} ${viewport.width}`
      // WARNING: every language and width shares one run id, so `uniq` alone repeats a slug.
      const own = (base: string) => uniq(`${base}-${locale}-${viewport.width}`)
      const phone = viewport.width < 700
      const t = translator(locale)
      const setup = () => setups.get(worldKey(locale, viewport))!
      const inContext = (browser: Browser, reader: Reader, run: (page: Page) => Promise<void>) =>
        inContextAt(browser, { baseURL, viewport, state: setup().states[reader] }, run)
      const article = (n: number) =>
        ({ collection: 'articles', id: setup().world.queue[n]!.id }) satisfies Doc
      const course = () => ({ collection: 'courses', id: setup().world.course.id }) satisfies Doc
      const submitted = () =>
        ({ collection: 'articles', id: setup().world.articles.submitted.id }) satisfies Doc

      const open = async (page: Page, doc?: Doc) => {
        await gotoLive(page, inboxUrl(locale, doc))
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(t('oneInbox.title'))
      }

      const openDecision = async (page: Page, doc: Doc) => {
        if (phone) await page.locator('[data-inbox-status-button]').click()
        await expect(decisionOf(page, doc)).toBeVisible()
      }

      const approve = async (page: Page, doc: Doc) => {
        await openDecision(page, doc)
        await move(page, 'approve').click()
      }

      test.describe(`portal Inbox (${at})`, () => {
        test(`an owner submits, the admin sees it live and decides, the owner sees the status (${at})`, async ({
          browser,
        }) => {
          const { world } = setup()
          const { create, submit } = trustedWrites(payload, track)
          const title = uniq(`Inbox live ${locale} ${viewport.width}`)
          const doc: Doc = {
            collection: 'articles',
            id: await create('articles', {
              title,
              slug: own('inbox-live'),
              authors: [Number(world.accounts.student.person)],
              tier: 'owner',
              requested_tier: 'community',
              review: { status: 'draft' },
            }),
          }
          await inContext(browser, 'admin', async (admin) => {
            await open(admin)
            await expect(rowOf(admin, doc)).toHaveCount(0)
            await submit('articles', doc.id)
            await expect(rowOf(admin, doc)).toContainText(title, { timeout: 15_000 })
            await inContext(browser, 'student', async (owner) => {
              await open(owner, doc)
              await openDecision(owner, doc)
              await expect(decisionOf(owner, doc)).toContainText(t('oneInbox.status.sent'))
              if (phone) await owner.keyboard.press('Escape')
              await rowOf(admin, doc).click()
              const sent = committed(admin, doc)
              await approve(admin, doc)
              expect((await sent).ok()).toBe(true)
              await openDecision(owner, doc)
              await expect(
                decisionOf(owner, doc).locator('[data-decided="published"]'),
              ).toBeVisible({ timeout: 15_000 })
            })
          })
        })

        test(`the old review links open the right item (${at})`, async ({ browser }) => {
          const doc = submitted()
          await inContext(browser, 'admin', async (page) => {
            for (const [from, to] of [
              [`/${locale}/tower/review/${doc.collection}/${doc.id}`, inboxUrl(locale, doc)],
              [
                `/${locale}/tower/inbox-next?item=${doc.collection}:${doc.id}`,
                inboxUrl(locale, doc),
              ],
              [`/${locale}/tower/review`, inboxUrl(locale)],
              [`/${locale}/tower/inbox-next`, inboxUrl(locale)],
              [`/${locale}/tower/review/users/1`, inboxUrl(locale)],
            ] as const) {
              await page.goto(from)
              await expect
                .poll(
                  () =>
                    decodeURIComponent(new URL(page.url()).pathname + new URL(page.url()).search),
                  {
                    message: from,
                  },
                )
                .toBe(to)
            }
            await gotoLive(page, `/${locale}/tower/review/${doc.collection}/${doc.id}`)
            await expect(rowOf(page, doc)).toHaveAttribute('aria-selected', 'true')
            await expect(page.locator('[data-inbox-focus="title"]')).toBeVisible()
          })
          await inContext(browser, 'fellow', async (page) => {
            await open(page)
            await page.goto(`/${locale}/tower/review/${doc.collection}/${doc.id}`)
            await expect(page.getByRole('heading', { level: 1 })).toHaveText(t('oneInbox.title'))
            await expect(rowOf(page, doc)).toHaveCount(0)
          })
        })

        test(`the page is server-rendered (${at})`, async ({ browser }) => {
          const doc = course()
          await inContext(browser, 'admin', async (page) => {
            const html = await (await page.request.get(inboxUrl(locale, doc))).text()
            expect(html).toContain(keyOf(doc))
          })
        })

        test(`the owner's and the admin's email links open the item (${at})`, async ({
          browser,
        }) => {
          const { world } = setup()
          const waiting: Doc = { collection: 'articles', id: world.articles.removalRequest.id }
          const admin = { id: world.accounts.admin.id, email: world.accounts.admin.email, locale }
          const url = new URL(
            reviewEmailUrl(admin, {
              collection: 'articles',
              id: waiting.id,
              viewer: 'admin',
              waiting: true,
            }),
          )
          expect(url.pathname + url.search).toBe(inboxUrl(locale, waiting))
          await inContext(browser, 'admin', async (page) => {
            await gotoLive(page, url.pathname + url.search)
            await expect(rowOf(page, waiting)).toHaveAttribute('aria-selected', 'true')
          })
          const owner = { id: world.accounts.fellow.id, email: world.accounts.fellow.email, locale }
          const ownerUrl = new URL(
            reviewEmailUrl(owner, {
              collection: 'courses',
              id: course().id,
              viewer: 'owner',
              waiting: false,
            }),
          )
          expect(ownerUrl.pathname).toBe(`/${locale}/tower/courses/${course().id}`)
        })

        test(`Publish as starts at the requested tier (${at})`, async ({ browser }) => {
          const doc = submitted()
          await inContext(browser, 'admin', async (page) => {
            await open(page, doc)
            await openDecision(page, doc)
            await expect(
              decisionOf(page, doc).getByRole('combobox', {
                name: t('oneInbox.decision.publishAs'),
              }),
            ).toContainText(t('oneInbox.tier.community'))
          })
        })

        test(`a course approval needs a cycle (${at})`, async ({ browser }) => {
          const doc = course()
          await inContext(browser, 'admin', async (page) => {
            await open(page, doc)
            await approve(page, doc)
            await expect(page.getByText(t('oneInbox.decision.cycleError'))).toBeVisible()
            await expect(
              page.getByRole('combobox', { name: t('oneInbox.decision.cycle') }),
            ).toBeFocused()
          })
        })

        test(`the build's undo window is 5 s (${at})`, async ({ browser }) => {
          const doc = article(4)
          await inContext(browser, 'admin', async (page) => {
            await open(page, doc)
            await approve(page, doc)
            await expect(page.locator('[data-undo-ms]').first()).toHaveAttribute(
              'data-undo-ms',
              String(UNDO_MS),
            )
            await undoOf(page).click()
            await expect(page.locator('[data-undo-ms]')).toHaveCount(0)
          })
        })

        test(`Decline asks for a note and sends it after a held key (${at})`, async ({
          browser,
        }) => {
          const doc = article(0)
          await inContext(browser, 'admin', async (page) => {
            await open(page, doc)
            await openDecision(page, doc)
            await move(page, 'decline').click()
            const dialog = page.getByRole('dialog').last()
            const confirm = dialog.getByRole('button', {
              name: t('oneInbox.noteModal.decline.hold'),
              exact: true,
            })
            await expect(confirm).toBeDisabled()
            await dialog
              .getByRole('textbox', { name: t('oneInbox.noteModal.note') })
              .fill('Please add a source.')
            const sent = committed(page, doc)
            await confirm.focus()
            await page.keyboard.down('Space')
            await expect(confirm).toBeHidden()
            await page.keyboard.up('Space')
            await expect(undoOf(page)).toBeVisible()
            const response = await sent
            expect(response.ok()).toBe(true)
            expect(response.request().postDataJSON()).toMatchObject({
              to: 'rejected',
              note: 'Please add a source.',
            })
          })
          await expect.poll(async () => (await storedState(doc)).review?.status).toBe('rejected')
        })

        test(`approve a course with cycle and tier, undo, approve again and let the timer end (${at})`, async ({
          browser,
        }) => {
          const doc = course()
          const { world } = setup()
          await inContext(browser, 'admin', async (page) => {
            await open(page, doc)
            await openDecision(page, doc)
            const decision = decisionOf(page, doc)
            await decision.getByRole('combobox', { name: t('oneInbox.decision.cycle') }).click()
            await page.getByRole('option', { name: world.cycle.title, exact: true }).click()
            await decision
              .getByRole('combobox', { name: t('oneInbox.decision.courseTier') })
              .click()
            await page
              .getByRole('option', { name: t('oneInbox.tier.community'), exact: true })
              .click()
            await move(page, 'approve').click()
            await undoOf(page).click()
            await openDecision(page, doc)
            await expect(
              decision.getByRole('combobox', { name: t('oneInbox.decision.cycle') }),
            ).toContainText(world.cycle.title)
            await expect(
              decision.getByRole('combobox', { name: t('oneInbox.decision.courseTier') }),
            ).toContainText(t('oneInbox.tier.community'))
            const sent = committed(page, doc)
            await move(page, 'approve').click()
            expect((await sent).ok()).toBe(true)
            await expect.poll(async () => (await storedState(doc))._status).toBe('published')
            expect((await storedState(doc)).tier).toBe('community')
          })
        })

        test(`reload during the window decides the item (${at})`, async ({ browser }) => {
          const doc = article(1)
          const { world } = setup()
          await inContext(browser, 'admin', async (page) => {
            await open(page, doc)
            await approve(page, doc)
            await expect(undoOf(page)).toBeVisible()
            await page.reload()
          })
          await expect.poll(async () => (await storedState(doc))._status).toBe('published')
          await expect
            .poll(async () => {
              const { docs } = await payload.find({
                collection: 'notifications',
                where: {
                  and: [
                    { recipient: { equals: world.accounts.student.id } },
                    { link: { equals: `/tower/inbox?item=articles:${doc.id}` } },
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
            await openDecision(page, doc)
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
                next: `/${locale}/tower`,
              })
              const order: string[] = []
              page.on('response', (response) => {
                if (response.url().includes(`/api/articles/${doc.id}/review`)) order.push('review')
              })
              page.on('request', (request) => {
                if (request.url().includes('/api/users/logout')) order.push('logout')
              })
              await open(page, doc)
              await approve(page, doc)
              await page
                .locator('[data-portal-rail]')
                .getByRole('button', { name: new RegExp(`^${portal.account.label}, `) })
                .click()
              await page.getByRole('menuitem', { name: portal.account.signOut }).click()
              await page.waitForURL('**/login**')
              expect(order.indexOf('review')).toBeGreaterThanOrEqual(0)
              expect(order.indexOf('review')).toBeLessThan(order.indexOf('logout'))
            })
            await expect.poll(async () => (await storedState(doc))._status).toBe('published')
          })

        test(`with reduced motion the ring stands still and the seconds show as text (${at})`, async ({
          browser,
        }) => {
          const doc = article(4)
          await inContext(browser, 'admin', async (page) => {
            await page.emulateMedia({ reducedMotion: 'reduce' })
            await open(page, doc)
            await approve(page, doc)
            const line = page
              .getByRole('list', { name: t('oneInbox.threadLabel') })
              .getByRole('listitem')
              .filter({ has: page.locator('[data-undo-ms]') })
            await expect(line.locator('[data-undo-ms]')).toHaveCSS('animation-name', 'none')
            await expect(line).toContainText(/\p{Nd}/u)
            await undoOf(page).click()
          })
        })

        test(`Undo all brings two items back (${at})`, async ({ browser }) => {
          const first = article(4)
          const second = article(5)
          await inContext(browser, 'admin', async (page) => {
            await open(page, first)
            await approve(page, first)
            if (phone) await page.getByRole('button', { name: t('oneInbox.item.back') }).click()
            await rowOf(page, second).click()
            await approve(page, second)
            const bar = page.locator('[data-pending-bar]')
            await expect(bar).toBeVisible()
            await bar.getByRole('button', { name: t('pending.bar.undoAll') }).click()
            await expect(bar).toHaveCount(0)
            for (const doc of [first, second])
              expect((await storedState(doc)).review?.status).toBe('submitted')
          })
        })

        test(`J, K, Enter and Esc move through the Inbox, and a keyboard walk decides and undoes (${at})`, async ({
          browser,
        }) => {
          const doc = article(5)
          await inContext(browser, 'admin', async (page) => {
            await page.emulateMedia({ reducedMotion: 'reduce' })
            await open(page)
            await expect(page.locator('html')).toHaveAttribute(
              'dir',
              locale === 'ar' ? 'rtl' : 'ltr',
            )
            const row = rowOf(page, doc)
            // WARNING: J and K step from the selected row, not the focused one. Open the item, then go back.
            await row.click()
            await expect(page.locator('[data-inbox-focus="title"]')).toBeFocused()
            await page.keyboard.press('Escape')
            await expect(row).toBeFocused()
            const focused = () =>
              page.evaluate(() => document.activeElement?.getAttribute('data-value') ?? '')
            await page.keyboard.press('j')
            await expect.poll(focused).not.toBe(keyOf(doc))
            await page.keyboard.press('k')
            await expect.poll(focused).toBe(keyOf(doc))
            await page.keyboard.press('Enter')
            await expect(page.locator('[data-inbox-focus="title"]')).toBeFocused()
            expect(decodeURIComponent(new URL(page.url()).search)).toBe(
              `?item=${doc.collection}:${doc.id}`,
            )
            await page.keyboard.press('Escape')
            await expect(row).toBeFocused()
            await page.keyboard.press('Enter')

            const reach = async (target: Locator) => {
              for (let i = 0; i < 200; i++) {
                if (await target.evaluate((el) => el === document.activeElement)) return
                await page.keyboard.press('Tab')
              }
              throw new Error('Tab never reached the target')
            }
            if (phone) {
              await reach(page.locator('[data-inbox-status-button]'))
              await page.keyboard.press('Enter')
            }
            await expect(decisionOf(page, doc)).toBeVisible()
            await reach(move(page, 'approve'))
            await page.keyboard.press('Enter')
            // WARNING: a closing phone sheet keeps its own keys. Press U only once focus is back in the Inbox.
            await expect(
              page.locator(`[data-inbox-focus="${phone ? 'title' : 'undo'}"]`),
            ).toBeFocused()
            await expect(undoOf(page)).toBeVisible()
            await page.keyboard.press('u')
            await expect(page.locator('[data-undo-ms]')).toHaveCount(0)
            expect((await storedState(doc)).review?.status).toBe('submitted')
          })
        })

        test(`axe finds no violation on the list or on an open item (${at})`, async ({
          browser,
        }) => {
          const doc = submitted()
          await inContext(browser, 'admin', async (page) => {
            await page.emulateMedia({ reducedMotion: 'reduce' })
            for (const target of [undefined, doc]) {
              await open(page, target)
              expect(
                await axeOver(page, known(inboxUrl(locale), 'admin', locale, viewport.width)),
                inboxUrl(locale, target),
              ).toEqual({})
            }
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
              await approve(page, doc)
              await page.getByRole('button', { name: t('oneInbox.item.back') }).click()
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
