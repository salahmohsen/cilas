import { expect, test, type Browser, type Page } from '@playwright/test'
import { getPayload, type Payload } from 'payload'

import { formatAmount } from '../src/lib/pricing'
import config from '../src/payload.config.js'
import { login } from '../testing/login.test-utils'
import {
  createTracker,
  holdInvitationBudget,
  RUN,
  uniq,
  uniqEmail,
} from '../testing/payload.fixture'
import {
  courseRoom,
  holdSpacesMode,
  inContext as inContextAt,
  LOCALES,
  MESSAGES,
  portalWorld,
  WIDTHS,
  type PortalWorld,
  type StorageState,
} from '../testing/portal.fixture'
import { gotoLive, gotoSettled, landed, mailOff } from '../testing/portal-e2e.test-utils'

type Role = 'admin' | 'fellow'
type Decision = 'pending' | 'accepted' | 'rejected'

const WORDS = MESSAGES.en.Portal.applicants
const AMOUNT = 350

const { track, trackMatching, cleanup } = createTracker()
let payload: Payload
let world: PortalWorld
let spaces: Awaited<ReturnType<typeof holdSpacesMode>>
let releaseInvitations: Awaited<ReturnType<typeof holdInvitationBudget>> | undefined
let baseURL: string | undefined
let seeded: Awaited<ReturnType<typeof seed>>
const states = {} as Record<Role, StorageState>

const seed = async () => {
  const form = track(
    'forms',
    await payload.create({
      collection: 'forms',
      data: {
        title: uniq('Applicants form'),
        confirmationType: 'redirect',
        redirect: { url: 'https://example.org/thanks' },
        fields: [
          { blockType: 'text', name: 'name', label: 'Name', required: true },
          { blockType: 'email', name: 'email', label: 'Email', required: true },
        ],
      },
      overrideAccess: true,
    }),
  ).id
  const place = track(
    'places',
    await payload.create({
      collection: 'places',
      data: { name: 'Applicants place', slug: uniq('applicants-place'), city: uniq('Applyville') },
      overrideAccess: true,
    }),
  ).id
  const cycle = track(
    'cycles',
    await payload.create({
      collection: 'cycles',
      data: {
        season: 'fall',
        start_year: 2099,
        place,
        start_date: '2099-10-04',
        registration: { method: 'form', form },
        pricing: [
          {
            course_types: ['THEMATIC'],
            pricing: {
              options: [{ amount: AMOUNT }, { amount: 900, default: true }],
              need_based_deductions: true,
            },
          },
        ],
      },
      overrideAccess: true,
    }),
  ).id
  const otherFellow = world.poster.person!
  const course = async (name: string, fellow: number) => {
    const { id } = track(
      'courses',
      await payload.create({
        collection: 'courses',
        data: {
          title: uniq(name),
          slug: uniq(name.toLowerCase().replace(/\W+/g, '-')),
          course_type: 'THEMATIC',
          tier: 'public',
          cycle,
          fellows: [fellow],
          registration: { mode: 'follow_cycle' },
          _status: 'published',
        },
        overrideAccess: true,
      }),
    )
    await courseRoom(payload, track, id)
    return id
  }
  const fellow = world.accounts.fellow.person!
  const courses = {
    first: await course('Applicants first', fellow),
    second: await course('Applicants second', fellow),
    foreign: await course('Applicants foreign', otherFellow),
  }
  const programme = track(
    'programmes',
    await payload.create({
      collection: 'programmes',
      data: {
        title: uniq('Applicants programme'),
        slug: uniq('applicants-programme'),
        kind: 'residency',
        registration: { method: 'form', form },
      },
      overrideAccess: true,
    }),
  ).id

  const apply = async (key: string, picks: { course: number; decision: Decision }[] | Decision) => {
    const name = `${key} applicant ${RUN}`
    const byCourse = Array.isArray(picks) ? picks : null
    const created = track(
      'form-submissions',
      await payload.create({
        collection: 'form-submissions',
        data: {
          form,
          submissionData: [
            { field: 'name', value: name },
            { field: 'email', value: uniqEmail(`applicant-${key.toLowerCase()}`) },
          ],
          target: byCourse
            ? { relationTo: 'cycles', value: cycle }
            : { relationTo: 'programmes', value: programme },
          choices: byCourse?.map((pick) => ({ course: pick.course, amount: AMOUNT })) ?? [],
        } as never,
        overrideAccess: true,
      }),
    )
    const decided = new Date().toISOString()
    const data = byCourse
      ? {
          choices: (created.choices ?? []).map((choice, index) => ({
            ...choice,
            decision: byCourse[index]!.decision,
            decided_at: byCourse[index]!.decision === 'pending' ? null : decided,
          })),
        }
      : picks === 'pending'
        ? null
        : { status: picks, decided_at: decided }
    if (data)
      await payload.update({
        collection: 'form-submissions',
        id: created.id,
        data: data as never,
        overrideAccess: true,
      })
    return { id: created.id, name }
  }
  const one = (key: string, decision: Decision) => apply(key, [{ course: courses.first, decision }])

  return {
    courses,
    programme,
    menu: await one('Menu', 'pending'),
    undo: await one('Undo', 'pending'),
    drag: await one('Drag', 'pending'),
    leave: await one('Leave', 'pending'),
    reopen: await one('Reopen', 'rejected'),
    refused: await one('Refused', 'accepted'),
    several: await apply(
      'Several',
      Object.values(courses).map((id) => ({ course: id, decision: 'pending' as const })),
    ),
    joins: await apply('Joins', 'pending'),
    turned: await apply('Turned', 'pending'),
    member: await apply('Member', 'accepted'),
  }
}

const inContext = (
  browser: Browser,
  { role, viewport }: { role: Role; viewport?: { width: number; height: number } },
  run: (page: Page) => Promise<void>,
) =>
  inContextAt(browser, { baseURL, viewport: viewport ?? WIDTHS.desktop, state: states[role] }, run)

const openBoard = async (page: Page, query = '', locale: 'en' | 'ar' = 'en') => {
  await gotoLive(page, `/${locale}/tower/applicants${query}`)
  await page
    .getByRole('searchbox', { name: MESSAGES[locale].Portal.applicants.search.label })
    .fill(RUN)
}

const itemOf = (page: Page, application: number, part: number | 'programme') =>
  page.locator(`[data-board-item="applicant:${application}:${part}"]`)
const faceOf = (page: Page, application: number, part: number | 'programme') =>
  itemOf(page, application, part).locator('[data-applicant-card]')
const inLane = (page: Page, lane: Decision, application: number, part: number | 'programme') =>
  page.locator(
    `[data-board-column="${lane}"]:not([data-slot="board-heading"]) [data-board-item="applicant:${application}:${part}"]`,
  )
const live = (page: Page) => page.locator('[data-portal-live]')

const focusCard = (page: Page, application: number, part: number | 'programme') =>
  itemOf(page, application, part).locator(':scope > [data-board-trigger]').focus()

const chooseByKeyboard = async (page: Page, name: string, item: string) => {
  const label = WORDS.card.move.replace('{name}', name)
  await page.getByRole('button', { name: label, exact: true }).focus()
  await page.keyboard.press('Enter')
  const entry = page.getByRole('menu').getByRole('menuitem', { name: item, exact: true })
  await expect(entry).toBeVisible()
  await entry.focus()
  await page.keyboard.press('Enter')
}

const choiceOf = async (application: number, course: number) => {
  const found = await payload.findByID({
    collection: 'form-submissions',
    id: application,
    depth: 0,
    overrideAccess: true,
  })
  return found.choices?.find((choice) => choice.course === course)?.decision ?? 'pending'
}
const statusOf = async (application: number) =>
  (
    await payload.findByID({
      collection: 'form-submissions',
      id: application,
      depth: 0,
      overrideAccess: true,
    })
  ).status

test.describe('portal applicants', () => {
  test.describe.configure({ mode: 'serial', timeout: 300_000 })

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(600_000)
    baseURL = test.info().project.use.baseURL
    payload = await getPayload({ config, key: uniq('portal-applicants') })
    mailOff(payload)
    spaces = await holdSpacesMode(payload)
    await spaces.set('on')
    releaseInvitations = await holdInvitationBudget('shared')
    world = await portalWorld(payload, track)
    seeded = await seed()
    for (const role of ['admin', 'fellow'] as const) {
      const context = await browser.newContext({ baseURL })
      try {
        await login({
          page: await context.newPage(),
          user: world.accounts[role],
          next: '/en/tower',
        })
        states[role] = await context.storageState()
      } finally {
        await context.close()
      }
    }
  })

  test.afterAll(async () => {
    try {
      if (seeded) {
        const courseLinks = Object.values(seeded.courses).map(
          (id) => `/tower/applicants?course=${id}`,
        )
        const submissionLinks = [
          seeded.menu.id,
          seeded.undo.id,
          seeded.drag.id,
          seeded.leave.id,
          seeded.reopen.id,
          seeded.refused.id,
          seeded.several.id,
          seeded.joins.id,
          seeded.turned.id,
          seeded.member.id,
        ].map((id) => `/tower/applicants?application=${id}`)
        await trackMatching(payload, 'notifications', {
          link: { in: [...courseLinks, ...submissionLinks] },
        })
        await trackMatching(payload, 'users', {
          and: [{ email: { like: 'applicant-' } }, { email: { like: RUN } }],
        })
        await trackMatching(payload, 'enrollments', {
          course: { in: Object.values(seeded.courses) },
        })
        await trackMatching(payload, 'memberships', { programme: { equals: seeded.programme } })
      }
      await cleanup(payload)
    } finally {
      await releaseInvitations?.()
      await spaces?.release()
    }
  })

  test('accepts from the menu by keyboard, moves focus on and sends the email', async ({
    browser,
  }) => {
    const { menu, courses } = seeded
    await inContext(browser, { role: 'admin' }, async (page) => {
      await openBoard(page)
      await chooseByKeyboard(page, menu.name, WORDS.move.accepted)
      await expect(faceOf(page, menu.id, courses.first)).toHaveAttribute('aria-busy', 'true')
      await expect(faceOf(page, menu.id, courses.first)).toContainText(/Email in \d+ s/)
      await expect(
        page.locator('[data-board-item]:focus-within > [data-board-trigger]'),
      ).toHaveCount(1)
      await expect(
        itemOf(page, menu.id, courses.first).locator(':scope > [data-board-trigger]'),
      ).not.toBeFocused()
      await expect(faceOf(page, menu.id, courses.first)).toContainText(WORDS.card.emailSent)
      await expect(inLane(page, 'accepted', menu.id, courses.first)).toHaveCount(1)
      expect(await choiceOf(menu.id, courses.first)).toBe('accepted')
    })
  })

  test('pauses on focus and takes a decision back with Escape', async ({ browser }) => {
    const { undo, courses } = seeded
    await inContext(browser, { role: 'admin' }, async (page) => {
      await openBoard(page)
      await chooseByKeyboard(page, undo.name, WORDS.move.rejected)
      await focusCard(page, undo.id, courses.first)
      await expect(faceOf(page, undo.id, courses.first)).toContainText(WORDS.line.paused)
      await page.keyboard.press('Escape')
      await expect(inLane(page, 'pending', undo.id, courses.first)).toHaveCount(1)
      await expect(faceOf(page, undo.id, courses.first)).not.toHaveAttribute('aria-busy')
      await expect(live(page)).toHaveText(WORDS.announce.undone.replace('{name}', undo.name))
      expect(await choiceOf(undo.id, courses.first)).toBe('pending')
    })
  })

  test('drags a card by keyboard, and Escape cancels a lift', async ({ browser }) => {
    const { drag, courses } = seeded
    await inContext(browser, { role: 'admin' }, async (page) => {
      await openBoard(page)
      await focusCard(page, drag.id, courses.first)
      await page.keyboard.press('Space')
      await page.keyboard.press('ArrowRight')
      await page.keyboard.press('Escape')
      await expect(inLane(page, 'pending', drag.id, courses.first)).toHaveCount(1)
      await expect(faceOf(page, drag.id, courses.first)).not.toHaveAttribute('aria-busy')

      await focusCard(page, drag.id, courses.first)
      await page.keyboard.press('Space')
      await page.keyboard.press('ArrowRight')
      await page.keyboard.press('Space')
      await expect(inLane(page, 'accepted', drag.id, courses.first)).toHaveCount(1)
      await expect(faceOf(page, drag.id, courses.first)).toHaveAttribute('aria-busy', 'true')
      await focusCard(page, drag.id, courses.first)
      await page.keyboard.press('Escape')
      await expect(inLane(page, 'pending', drag.id, courses.first)).toHaveCount(1)
    })
  })

  test('commits a decision after the reader leaves for Courses', async ({ browser }) => {
    const { leave, courses } = seeded
    await inContext(browser, { role: 'admin' }, async (page) => {
      await openBoard(page)
      await chooseByKeyboard(page, leave.name, WORDS.move.accepted)
      await page
        .getByRole('navigation', { name: MESSAGES.en.Portal.nav.label, exact: true })
        .getByRole('link', { name: new RegExp(`^${MESSAGES.en.Portal.nav.courses}`) })
        .click()
      await page.waitForURL('**/en/tower/courses')
      await expect
        .poll(() => choiceOf(leave.id, courses.first), { timeout: 30_000 })
        .toBe('accepted')
    })
  })

  test('reopens a declined card with no email, and refuses Accepted to Declined', async ({
    browser,
  }) => {
    const { reopen, refused, courses } = seeded
    await inContext(browser, { role: 'admin' }, async (page) => {
      await openBoard(page)
      await chooseByKeyboard(page, reopen.name, WORDS.move.pending)
      await expect(inLane(page, 'pending', reopen.id, courses.first)).toHaveCount(1)
      await expect(live(page)).toHaveText(WORDS.announce.reopened)
      expect(await choiceOf(reopen.id, courses.first)).toBe('pending')

      await focusCard(page, refused.id, courses.first)
      await page.keyboard.press('Space')
      await page.keyboard.press('ArrowRight')
      await page.keyboard.press('Space')
      await expect(live(page)).toHaveText(WORDS.announce.reopenFirst)
      await expect(inLane(page, 'accepted', refused.id, courses.first)).toHaveCount(1)
      expect(await choiceOf(refused.id, courses.first)).toBe('accepted')
    })
  })

  test('decides programme applications and keeps an accepted one closed', async ({ browser }) => {
    const { joins, turned, member } = seeded
    await inContext(browser, { role: 'admin' }, async (page) => {
      await openBoard(page)
      await chooseByKeyboard(page, joins.name, WORDS.move.accepted)
      await expect(faceOf(page, joins.id, 'programme')).toContainText(WORDS.card.emailSent)
      expect(await statusOf(joins.id)).toBe('accepted')

      await chooseByKeyboard(page, turned.name, WORDS.move.rejected)
      await expect(faceOf(page, turned.id, 'programme')).toContainText(WORDS.card.emailSent)
      expect(await statusOf(turned.id)).toBe('rejected')
      await chooseByKeyboard(page, turned.name, WORDS.move.pending)
      await expect(inLane(page, 'pending', turned.id, 'programme')).toHaveCount(1)
      await expect.poll(() => statusOf(turned.id)).toBe('new')

      await page
        .getByRole('button', {
          name: WORDS.card.move.replace('{name}', member.name),
          exact: true,
        })
        .click()
      await expect(page.getByRole('menu').getByRole('menuitem')).toHaveText([WORDS.move.emailSent])
      await page.keyboard.press('Escape')
      await focusCard(page, member.id, 'programme')
      await page.keyboard.press('Space')
      await page.keyboard.press('ArrowLeft')
      await page.keyboard.press('Space')
      await expect(live(page)).toHaveText(WORDS.announce.membership)
      await expect(inLane(page, 'accepted', member.id, 'programme')).toHaveCount(1)
    })
  })

  test('shows the other choices of one applicant and the read-only application', async ({
    browser,
  }) => {
    const { several, courses } = seeded
    await inContext(browser, { role: 'admin' }, async (page) => {
      await openBoard(page)
      await itemOf(page, several.id, courses.first)
        .getByRole('button', { name: '3 courses', exact: true })
        .click()
      await expect(page.getByRole('tooltip')).toContainText(uniq('Applicants second'))
      await page.keyboard.press('Escape')
      await focusCard(page, several.id, courses.first)
      await page.keyboard.press('Enter')
      const panel = page.getByRole('dialog', { name: several.name })
      await expect(
        panel.getByRole('region', { name: WORDS.panel.otherChoices, exact: true }),
      ).toContainText(uniq('Applicants foreign'))
      await expect(panel.locator('form[data-review]')).toBeVisible()
      await expect(panel.locator('form[data-review] input[type="email"]')).toBeDisabled()
    })
  })

  test('narrows to the course or programme a shared address names', async ({ browser }) => {
    const { several, joins, courses, programme } = seeded
    await inContext(browser, { role: 'admin' }, async (page) => {
      await openBoard(page, `?course=${courses.second}`)
      await expect(page.locator('[data-board-item]')).toHaveCount(1)
      await expect(itemOf(page, several.id, courses.second)).toBeVisible()
      await openBoard(page, `?programme=${programme}`)
      await expect(page.locator('[data-board-item]')).toHaveCount(3)
      await gotoLive(page, `/en/tower/applicants?application=${joins.id}`)
      await expect(page.getByRole('dialog', { name: joins.name })).toBeVisible()
    })
  })

  test('a Fellow reads their own courses with the money and cannot decide', async ({ browser }) => {
    const { several, joins, courses } = seeded
    await inContext(browser, { role: 'fellow' }, async (page) => {
      await openBoard(page)
      await expect(itemOf(page, several.id, courses.first)).toBeVisible()
      await expect(itemOf(page, several.id, courses.second)).toBeVisible()
      await expect(itemOf(page, several.id, courses.foreign)).toHaveCount(0)
      await expect(itemOf(page, joins.id, 'programme')).toHaveCount(0)
      await expect(faceOf(page, several.id, courses.first)).toContainText(
        formatAmount(AMOUNT, 'en'),
      )
      await expect(page.locator('[data-draggable]')).toHaveCount(0)
      await expect(
        page.getByRole('button', {
          name: WORDS.card.move.replace('{name}', several.name),
          exact: true,
        }),
      ).toHaveCount(0)
      await focusCard(page, several.id, courses.first)
      await page.keyboard.press('Enter')
      const panel = page.getByRole('dialog', { name: several.name })
      await expect(panel.locator('form[data-review]')).toBeVisible()
      await expect(
        panel.getByRole('button', { name: WORDS.panel.accept, exact: true }),
      ).toHaveCount(0)
      await expect(panel).not.toContainText(WORDS.panel.otherChoices)
    })
  })

  test('a signed-out reader opens a shared link, signs in and lands on the applicant', async ({
    browser,
  }) => {
    const { several, courses } = seeded
    const query = new URLSearchParams({
      application: String(several.id),
      choice: `course:${courses.second}`,
    })
    const target = `/en/tower/applicants?${query}`
    const context = await browser.newContext({ baseURL })
    try {
      const page = await context.newPage()
      await page.goto(`${target}&utm_source=mail`)
      await page.waitForURL(
        (url) => url.pathname === '/en/login' && url.searchParams.get('next') === target,
      )
      const { email, password } = world.accounts.admin
      await page.getByRole('textbox', { name: 'Email', exact: true }).fill(email)
      await page.getByLabel('Password', { exact: true }).fill(password)
      await page.getByRole('button', { name: 'Sign in', exact: true }).click()
      await landed(page, (url) => url.pathname + url.search === target)
      const panel = page.getByRole('dialog', { name: several.name })
      await expect(panel.locator('h3').first()).toContainText(uniq('Applicants second'))
    } finally {
      await context.close()
    }
  })

  test("a Fellow's course opens in the side panel, which links to the applicants that wait", async ({
    browser,
  }) => {
    const { courses } = seeded
    await inContext(browser, { role: 'fellow' }, async (page) => {
      await gotoSettled(page, '/en/tower/courses')
      const row = page.locator(`[data-list-rows] li:has(a[data-open-id="${courses.second}"])`)
      await expect(row.locator('a')).toHaveCount(1)
      await row.locator('a[data-open-id]').click()
      const link = page
        .locator('[data-side-panel], [role="dialog"]')
        .locator(`a[href="/en/tower/applicants?course=${courses.second}"]`)
      await expect(link).toHaveText('1 applicant waits. View list')
      await link.click()
      await landed(page, `**/en/tower/applicants?course=${courses.second}`)
      await expect(page.locator('[data-board-item]').first()).toBeVisible()
    })
  })

  for (const locale of LOCALES)
    for (const viewport of Object.values(WIDTHS))
      test(`the board fits the screen (${locale} ${viewport.width})`, async ({ browser }) => {
        const { several, courses } = seeded
        await inContext(browser, { role: 'admin', viewport }, async (page) => {
          await openBoard(page, '', locale)
          await expect(itemOf(page, several.id, courses.first)).toBeVisible()
          expect(
            await page.evaluate(() => {
              const root = document.scrollingElement!
              return root.scrollWidth - root.clientWidth
            }),
          ).toBeLessThanOrEqual(0)
        })
      })
})
