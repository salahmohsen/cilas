import { cleanup, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'

import '../../components/arc/foundation.css'
import '../../app/(frontend)/skin.css'
import '../theme/tokens.css'
import { renderWithBrowserNavigation } from '../../../testing/browser-navigation.test-utils'
import { IntlProvider, messagesOf } from '../../../testing/intl.test-utils'
import { emulatePlatform, resetPlatform } from '../../../testing/platform.test-utils'
import { LiveRegion } from '../feedback/announce'
import { FoldButton } from './fold-button'
import { FoldProvider } from './fold-state'
import { Sidebar } from './sidebar'

const clearCookies = () => {
  for (const pair of document.cookie.split(';')) {
    const name = pair.split('=')[0]!.trim()
    if (name) document.cookie = `${name}=; Path=/; Max-Age=0`
  }
}

const FOLD_KEYS = '{Control>}\\{/Control}'
const APPLE_FOLD_KEYS = '{Meta>}\\{/Meta}'

const renderFold = (locale: 'en' | 'ar' = 'en') =>
  renderWithBrowserNavigation(
    <IntlProvider locale={locale}>
      <LiveRegion />
      <FoldProvider folded={false} accountId={7}>
        <div data-page="spaces">
          <div style={{ position: 'relative', inlineSize: 300, blockSize: 100 }}>
            <FoldButton />
          </div>
          <input aria-label="probe" />
          <Sidebar items={[]} spaces={[]} />
        </div>
      </FoldProvider>
    </IntlProvider>,
  )

const fold = () => screen.getByRole('button', { name: /^(Collapse|Expand) sidebar$/ })
const arabicFold = () => screen.getByRole('button', { name: messagesOf.ar.Portal.fold.fold })
const region = () => document.querySelector('[data-portal-live]')!
const sidebar = () => document.querySelector('nav')!.parentElement!

beforeEach(async () => {
  await emulatePlatform('Linux')
})

afterEach(async () => {
  cleanup()
  clearCookies()
  document.documentElement.removeAttribute('dir')
  await resetPlatform()
})

describe('FoldProvider', () => {
  it('Ctrl+\\ on the page folds, writes the cookie and announces; a second press unfolds', async () => {
    await page.viewport(1440, 800)
    renderFold()
    document.body.focus()
    await userEvent.keyboard(FOLD_KEYS)
    expect(fold()).toHaveAttribute('aria-expanded', 'false')
    await waitFor(() => expect(sidebar()).toHaveAttribute('data-folded'))
    expect(document.cookie).toContain('portal-folded-7=1')
    await waitFor(() => expect(region()).toHaveTextContent('Sidebar collapsed'))
    await userEvent.keyboard(FOLD_KEYS)
    expect(fold()).toHaveAttribute('aria-expanded', 'true')
    expect(document.cookie).not.toContain('portal-folded-7')
    await waitFor(() => expect(region()).toHaveTextContent('Sidebar expanded'))
  })

  it('on an Apple keyboard Command folds and Ctrl does not', async () => {
    await emulatePlatform('macOS')
    await page.viewport(1440, 800)
    renderFold()
    document.body.focus()
    await userEvent.keyboard(FOLD_KEYS)
    expect(fold()).toHaveAttribute('aria-expanded', 'true')
    await userEvent.keyboard(APPLE_FOLD_KEYS)
    expect(fold()).toHaveAttribute('aria-expanded', 'false')
  })

  it('a bare backslash and [ change nothing', async () => {
    await page.viewport(1440, 800)
    renderFold()
    document.body.focus()
    await userEvent.keyboard('\\[[')
    expect(fold()).toHaveAttribute('aria-expanded', 'true')
  })

  it('the fold key in an input changes nothing', async () => {
    await page.viewport(1440, 800)
    renderFold()
    screen.getByRole('textbox', { name: 'probe' }).focus()
    await userEvent.keyboard(FOLD_KEYS)
    expect(fold()).toHaveAttribute('aria-expanded', 'true')
  })

  it.each([
    ['Linux', 'Control+\\'],
    ['macOS', 'Meta+\\'],
  ] as const)('on %s the button names %s as its key, and its target', async (platform, keys) => {
    await emulatePlatform(platform)
    renderFold()
    expect(fold()).toHaveAttribute('aria-keyshortcuts', keys)
    expect(fold()).toHaveAttribute('aria-controls', 'portal-nav')
    expect(document.getElementById('portal-nav')?.tagName).toBe('NAV')
  })

  it.each([
    ['en', 'ltr', 'Collapse sidebar'],
    ['ar', 'rtl', messagesOf.ar.Portal.fold.fold],
  ] as const)('the tooltip is the label and its caps alone (%s)', async (locale, dir, label) => {
    await page.viewport(1440, 800)
    document.documentElement.dir = dir
    renderFold(locale)
    await userEvent.hover(locale === 'en' ? fold() : arabicFold())
    const tooltip = await screen.findByRole('tooltip', { hidden: true })
    expect(locale === 'en' ? fold() : arabicFold()).not.toHaveAttribute('aria-describedby')
    const caps = [...tooltip.querySelectorAll('kbd')]
    expect(caps.map((cap) => cap.textContent)).toEqual(['Ctrl', '\\'])
    expect(caps[0]!.getBoundingClientRect().left).toBeLessThan(
      caps[1]!.getBoundingClientRect().left,
    )
    await waitFor(() => expect(tooltip.textContent).toBe(`${label} Ctrl\\`))
  })

  it('starts folded in a narrow window, and an unfold there leaves the cookie alone', async () => {
    await page.viewport(768, 800)
    renderFold()
    await waitFor(() => expect(sidebar()).toHaveAttribute('data-folded'))
    expect(fold()).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(fold())
    expect(fold()).toHaveAttribute('aria-expanded', 'true')
    expect(document.cookie).not.toContain('portal-folded-7')
    await page.viewport(1440, 800)
    await waitFor(() => expect(fold()).toHaveAttribute('aria-expanded', 'true'))
  })

  it('the key does nothing in the phone layout', async () => {
    await page.viewport(390, 800)
    renderFold()
    document.body.focus()
    await userEvent.keyboard(FOLD_KEYS)
    expect(document.querySelector('[data-portal-fold]')).toHaveAttribute('aria-expanded', 'true')
  })
})
