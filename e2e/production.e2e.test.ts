import { expect, test } from '@playwright/test'

import { articleSlug, courseSlug } from '../scripts/smoke.fixture'

const paths = [
  ...['en', 'ar'].flatMap((locale) =>
    [
      '',
      '/contact',
      `/study/${courseSlug}`,
      `/articles/${articleSlug}`,
      '/study/bridge',
      '/study/bridge/apply',
    ].map((page) => `/${locale}${page}`),
  ),
  '/en/study',
  '/en/events',
  '/en/login',
]

test('a trailing slash redirects once, to the address without it', async ({ request }) => {
  const redirect = await request.get('/en/?x=1', { maxRedirects: 0 })
  expect(redirect.status()).toBe(308)
  expect(redirect.headers().location).toBe('/en?x=1')
  expect((await request.get('/en/')).status()).toBe(200)
})

for (const path of paths) {
  test(`production JavaScript renders ${path}`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.setExtraHTTPHeaders({ 'Accept-Language': path.startsWith('/ar') ? 'en' : 'ar' })
    const response = await page.goto(path, { waitUntil: 'networkidle' })

    expect(response?.status()).toBe(200)
    expect(await response!.headerValue('set-cookie')).toBeNull()
    await expect(page.locator('.site-header')).toBeVisible()
    await expect(page.getByRole('heading').first()).toBeVisible()
    await expect(page.getByRole('heading', { name: 'This page couldn’t load' })).toHaveCount(0)
    expect(errors).toEqual([])

    if (path.endsWith('/study/bridge/apply')) {
      await expect(page.getByRole('textbox', { name: 'Why apply?' })).toBeVisible()
    }
    if (path === '/en' || path === '/en/contact') {
      const name = page.getByRole('textbox', { name: 'Name', exact: true })
      await name.fill('Smoke visitor')
      await expect(name).toHaveValue('Smoke visitor')
      await page.getByRole('button', { name: 'Send message', exact: true }).click()
      await expect(page.getByRole('textbox', { name: 'Email', exact: true })).toHaveAttribute(
        'aria-invalid',
        'true',
      )
    }
  })
}
