import AxeBuilder from '@axe-core/playwright'
import { expect, type Page } from '@playwright/test'
import type { Payload } from 'payload'

import KNOWN from '../e2e/portal-axe-known.json'
import { pushConfig } from '../src/lib/push/config'
import {
  LOCALES,
  localePath,
  MESSAGES,
  WIDTHS,
  type Locale,
  type PortalRole,
  type PortalWorld,
} from './portal.fixture'

export const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

/** The four shell routes, in the order `portalRoutes` opens them: the shell's axe loop pairs them by index. */
export const ROUTE_SHAPES = [
  ['/tower', /^\/[a-z]{2}\/tower$/],
  ['/tower/course/*', /^\/[a-z]{2}\/tower\/course\/[^/]+$/],
  ['/tower/community', /^\/[a-z]{2}\/tower\/community$/],
  ['/tower/community/*', /^\/[a-z]{2}\/tower\/community\/[^/]+$/],
] as const

/** The list routes (phase 1b). They have no known axe problems. */
export const LIST_SHAPES = [
  ['/tower/articles', /^\/[a-z]{2}\/tower\/articles$/],
  ['/tower/courses', /^\/[a-z]{2}\/tower\/courses$/],
] as const

/** The other portal pages. Their own e2e files run their axe scans. */
export const PAGE_SHAPES = [
  ['/tower/account', /^\/[a-z]{2}\/tower\/account$/],
  ['/tower/inbox', /^\/[a-z]{2}\/tower\/inbox$/],
  ['/tower/calendar', /^\/[a-z]{2}\/tower\/calendar$/],
  ['/tower/articles/*', /^\/[a-z]{2}\/tower\/articles\/\d+$/],
  ['/tower/courses/*', /^\/[a-z]{2}\/tower\/courses\/\d+$/],
] as const

export type RouteShape =
  | (typeof ROUTE_SHAPES)[number][0]
  | (typeof LIST_SHAPES)[number][0]
  | (typeof PAGE_SHAPES)[number][0]
export type Known = Partial<Record<RouteShape, Record<string, Record<string, number>>>>

export const shapeOf = (route: string) => {
  const shape = [...ROUTE_SHAPES, ...LIST_SHAPES, ...PAGE_SHAPES].find(([, pattern]) =>
    pattern.test(route),
  )
  if (!shape) throw new Error(`no route shape for ${route}`)
  return shape[0]
}

/** The most nodes per axe rule that a route may have: base problems taken on main (Deviation 14). */
export const known = (route: string, role: PortalRole, locale: Locale, width: number) =>
  (KNOWN as Known)[shapeOf(route)]?.[`${role} ${locale} ${width}`] ?? {}

export const portalRoutes = (world: PortalWorld, locale: Locale) =>
  ['/en/tower', world.course.path, '/en/tower/community', world.community.path].map((path) =>
    localePath(path, locale),
  )

export const axeViolations = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page })
    .withTags(AXE_TAGS)
    .exclude('nextjs-portal')
    .analyze()
  return violations
}

/** Each axe rule with more nodes than `allowed` gives it, with those nodes' targets: `{}` when clean. */
export const axeOver = async (page: Page, allowed: Record<string, number>) =>
  Object.fromEntries(
    (await axeViolations(page))
      .filter((v) => v.nodes.length > (allowed[v.id] ?? 0))
      .map((v) => [v.id, v.nodes.map((node) => node.target.join(' '))]),
  )

export const PHONE = WIDTHS.phone

/** Marks `<html data-work-stream-open>` when the next document's own notification stream opens. */
export const observeWorkStream = (page: Page) =>
  page.addInitScript({
    content: `
      window.EventSource = new Proxy(window.EventSource, {
        construct(target, args) {
          const stream = Reflect.construct(target, args)
          if (new URL(stream.url).pathname === '/api/notifications/stream') {
            stream.addEventListener('open', () => {
              document.documentElement.dataset.workStreamOpen = 'true'
            })
          }
          return stream
        },
      })
    `,
  })

/**
 * Returns once the document is settled. React keeps a streamed part in a hidden `S:<n>` block
 * until it reveals it, a moment after `load`. The client can render that part itself first, and
 * until the block goes, a selector that does not skip hidden nodes finds each thing twice. Every
 * page with a `loading.tsx` streams, so wait for this after each document load.
 */
export const settled = (page: Page) => expect(page.locator('div[hidden][id^="S:"]')).toHaveCount(0)

/** Opens `path` and returns its response once the document is settled. */
export const gotoSettled = async (page: Page, path: string) => {
  const response = await page.goto(path)
  await settled(page)
  return response
}

/** Waits for the address to match `url`, then for that document to settle (a form or plain link loads a new one). */
export const landed = async (page: Page, url: Parameters<Page['waitForURL']>[0]) => {
  await page.waitForURL(url)
  await settled(page)
}

/**
 * Opens `path` and returns once that document is settled and hears new notifications. A wait for
 * any stream response is not enough: the page being left can answer it.
 */
export const gotoLive = async (page: Page, path: string) => {
  await observeWorkStream(page)
  await gotoSettled(page, path)
  await expect(page.locator('html')).toHaveAttribute('data-work-stream-open', 'true')
}

/** Opens the phone More sheet from the bottom bar; returns the open sheet. */
export const openMore = async (page: Page, locale: Locale) => {
  const portal = MESSAGES[locale].Portal
  await page
    .getByRole('navigation', { name: portal.nav.label, exact: true })
    .getByRole('button', { name: portal.nav.more, exact: true })
    .click()
  const sheet = page.getByRole('dialog', { name: portal.nav.more, exact: true })
  await expect(sheet).toBeVisible()
  return sheet
}

/**
 * The nav items each role sees, in nav order: the one table the nav
 * assertions read. A later phase adds rows only. `href` has no locale.
 */
export const NAV_BY_ROLE = {
  admin: [
    { key: 'home', href: '/tower', group: 'top', external: false },
    { key: 'inbox', href: '/tower/inbox', group: 'top', external: false },
    { key: 'calendar', href: '/tower/calendar', group: 'top', external: false },
    { key: 'articles', href: '/tower/articles', group: 'admin', external: false },
    { key: 'courses', href: '/tower/courses', group: 'admin', external: false },
    { key: 'applicants', href: '/tower/applicants', group: 'admin', external: false },
    { key: 'openDashboard', href: '/admin', group: 'admin', external: true },
  ],
  fellow: [
    { key: 'home', href: '/tower', group: 'top', external: false },
    { key: 'inbox', href: '/tower/inbox', group: 'top', external: false },
    { key: 'calendar', href: '/tower/calendar', group: 'top', external: false },
    { key: 'articles', href: '/tower/articles', group: 'myWork', external: false },
    { key: 'courses', href: '/tower/courses', group: 'myWork', external: false },
    { key: 'applicants', href: '/tower/applicants', group: 'teaching', external: false },
  ],
  student: [
    { key: 'home', href: '/tower', group: 'top', external: false },
    { key: 'inbox', href: '/tower/inbox', group: 'top', external: false },
    { key: 'calendar', href: '/tower/calendar', group: 'top', external: false },
    { key: 'articles', href: '/tower/articles', group: 'myWork', external: false },
  ],
} as const satisfies Record<
  PortalRole,
  readonly { key: string; href: string; group: string; external: boolean }[]
>

/** A nav item's link as the page writes it: in the page's language unless it leaves the portal. */
export const navHref = (item: { href: string; external: boolean }, locale: Locale) =>
  item.external ? item.href : `/${locale}${item.href}`

/** A nav link's name with or without its count: "Inbox" or "Inbox, 3 tasks". */
export const navName = (label: string) =>
  new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:[,\u060C]|$)`)

/**
 * Stops a write run unless mail and push are off: a world write or a submit then runs its
 * hooks against a database that holds real admin addresses. The runner and the server it
 * talks to both start with the mail, push and search keys empty (`verify.sh`'s env has none).
 */
export const mailOff = (payload: Payload) => {
  if (payload.email.name !== 'console') throw new Error('mail is on: refusing to write')
  if (pushConfig() !== null) throw new Error('push is on: refusing to write')
}

/**
 * The admin REST session the portal e2e files share: sign in for a JWT, write through the
 * app so it revalidates the public calendar list, and wait for that list to show a slug.
 * The standalone Local API cannot clear the Next cache.
 */
export const adminApi = async (
  baseURL: string | undefined,
  account: { email: string; password: string },
) => {
  const signedIn = await fetch(`${baseURL}/api/users/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: account.email, password: account.password }),
  })
  const { token } = (await signedIn.json()) as { token: string }
  const call = (path: string, method: 'PATCH' | 'DELETE', data?: object) =>
    fetch(`${baseURL}/api/${path}`, {
      method,
      headers: { 'content-type': 'application/json', authorization: `JWT ${token}` },
      body: data && JSON.stringify(data),
    })
  return {
    call,
    revalidateEvent: async (id: number | string, title: string) => {
      expect((await call(`events/${id}?locale=en`, 'PATCH', { title })).ok).toBe(true)
    },
    waitForPublicCalendar: async (slug: string, date: string) => {
      for (const locale of LOCALES)
        await expect
          .poll(
            async () =>
              (
                await (await fetch(`${baseURL}/${locale}/calendar?view=week&date=${date}`)).text()
              ).includes(slug),
            { timeout: 60_000 },
          )
          .toBe(true)
    },
  }
}
export type AdminApi = Awaited<ReturnType<typeof adminApi>>
