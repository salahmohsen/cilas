import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { cdp, page } from 'vitest/browser'

import '../../components/arc/foundation.css'
import '../theme/tokens.css'
import { setClipboardAccess } from '../../../testing/clipboard.test-utils'
import { IntlProvider } from '../../../testing/intl.test-utils'
import { PortalPageHeader } from './page-header'

const tailwindBorderBox = document.createElement('style')
tailwindBorderBox.textContent = '*, ::before, ::after { box-sizing: border-box; }'
document.head.append(tailwindBorderBox)

afterEach(() => {
  cleanup()
  document.documentElement.removeAttribute('dir')
})

const PRIMARY = { label: 'New article', href: '/admin/collections/articles/create' }

const header = (props: Partial<React.ComponentProps<typeof PortalPageHeader>> = {}) =>
  render(
    <IntlProvider locale="en">
      <PortalPageHeader title="My articles" {...props} />
    </IntlProvider>,
  )

const box = (el: Element) => el.getBoundingClientRect()

describe('PortalPageHeader layout (taste T-025)', () => {
  for (const width of [390, 1440])
    it(`the h1 and the page below stay where they are with no primary action (${width})`, async () => {
      await page.viewport(width, 800)
      const measure = (primary?: typeof PRIMARY) => {
        const view = header({ primary })
        const top = box(view.container.querySelector('h1')!).top
        const bottom = box(view.container.querySelector('header')!).bottom
        view.unmount()
        return { top, bottom }
      }
      expect(measure()).toEqual(measure(PRIMARY))
    })

  it('is a 52px row whose last crumb is the 13px medium h1', async () => {
    await page.viewport(1440, 800)
    const { container } = header({ primary: PRIMARY, share: true })
    const h1 = container.querySelector('h1')!
    expect(getComputedStyle(h1).fontSize).toBe('13px')
    expect(getComputedStyle(h1).fontWeight).toBe('500')
    expect(box(container.querySelector('header')!).height).toBe(53)
    for (const action of container.querySelectorAll('button, a[href^="/admin"]')) {
      expect(box(action).height).toBe(32)
      expect(getComputedStyle(action).borderRadius).toBe('8px')
    }
  })

  it('below 600px keeps the current crumb alone and names its icon actions', async () => {
    await page.viewport(390, 800)
    const view = header({ share: true, meta: '24 articles' })
    expect(view.getByRole('button', { name: 'Share' })).toBeTruthy()
    expect(box(view.getByRole('button', { name: 'Share' })).width).toBe(32)
    expect(view.queryByRole('link', { name: 'Pigeon Tower' })).toBeNull()
    expect(getComputedStyle(view.getByText('24 articles')).display).toBe('none')
  })

  it('gives the parent crumb a 44px target under a finger', async () => {
    await page.viewport(700, 800)
    await cdp().send('Emulation.setTouchEmulationEnabled', { enabled: true })
    try {
      expect(matchMedia('(pointer: coarse)').matches).toBe(true)
      const crumb = box(header().getByRole('link', { name: 'Pigeon Tower' }))
      expect(Math.min(crumb.width, crumb.height)).toBeGreaterThanOrEqual(44)
    } finally {
      await cdp().send('Emulation.setTouchEmulationEnabled', { enabled: false })
    }
  })

  it('mirrors the chevron in right to left', async () => {
    await page.viewport(1440, 800)
    document.documentElement.dir = 'rtl'
    const { container } = header()
    expect(getComputedStyle(container.querySelector('li > svg')!).transform).toBe(
      'matrix(-1, 0, 0, 1, 0, 0)',
    )
  })

  it('copies the address of the view on Share', async () => {
    await page.viewport(1440, 800)
    await setClipboardAccess('granted')
    const view = header({ share: true })
    view.getByRole('button', { name: 'Share' }).click()
    await view.findByRole('button', { name: 'Link copied' })
    expect(await navigator.clipboard.readText()).toBe(window.location.href)
  })
})
