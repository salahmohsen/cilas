import { expect, test, type Page } from '@playwright/test'
import { getPayload, type Payload } from 'payload'

import { INBOX_PATH } from '../src/lib/reviewed-collections'
import config from '../src/payload.config.js'
import { login } from '../testing/login.test-utils'
import { createTracker, uniq, uniqEmail } from '../testing/payload.fixture'
import { ACCOUNT_ROLES, PASSWORD } from '../testing/portal.fixture'

const { track, cleanup } = createTracker()
let payload: Payload
const email = uniqEmail('viewport-fit')

const viewportMeta = (page: Page) => page.locator('meta[name="viewport"]').getAttribute('content')

test.describe('viewport-fit', () => {
  test.beforeAll(async () => {
    payload = await getPayload({ config, key: uniq('viewport-fit') })
    track(
      'users',
      await payload.create({
        collection: 'users',
        data: { email, password: PASSWORD, roles: [...ACCOUNT_ROLES.admin] },
        overrideAccess: true,
      }),
    )
  })

  test.afterAll(async () => {
    await cleanup(payload)
    await payload.destroy()
  })

  test('a public page lets the page reach the iPhone safe area', async ({ page }) => {
    await page.goto('/en')
    expect(await viewportMeta(page)).toContain('viewport-fit=cover')
  })

  test('the Inbox keeps viewport-fit with its own interactive-widget', async ({ page }) => {
    test.setTimeout(120_000)
    const next = `/en${INBOX_PATH}`
    await login({ page, user: { email, password: PASSWORD }, next })
    const content = await viewportMeta(page)
    expect(content).toContain('viewport-fit=cover')
    expect(content).toContain('interactive-widget=resizes-content')
  })
})
