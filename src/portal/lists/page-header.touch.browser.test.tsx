import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'

import '../../components/arc/foundation.css'
import '../theme/tokens.css'
import { IntlProvider } from '../../../testing/intl.test-utils'
import { PortalPageHeader } from './page-header'

const tailwindBorderBox = document.createElement('style')
tailwindBorderBox.textContent = '*, ::before, ::after { box-sizing: border-box; }'
document.head.append(tailwindBorderBox)

afterEach(cleanup)

const header = (props: Partial<React.ComponentProps<typeof PortalPageHeader>>) =>
  render(
    <IntlProvider locale="en">
      <PortalPageHeader title="A course" {...props} />
    </IntlProvider>,
  )

const box = (el: Element) => el.getBoundingClientRect()
const middle = (el: Element) => box(el).top + box(el).height / 2
const SECTION = [{ label: 'Courses', href: '#courses' }]

describe('PortalPageHeader under a finger', () => {
  it('gives the parent crumb a 44px target with its word on the title line', async () => {
    await page.viewport(390, 844)
    const view = header({ crumbs: SECTION })
    const parent = view.getByRole('link', { name: 'Courses' })
    expect(box(parent).height).toBeGreaterThanOrEqual(44)
    expect(box(parent).width).toBeGreaterThanOrEqual(44)
    const word = document.createRange()
    word.selectNodeContents(parent.firstChild!)
    const wordBox = word.getBoundingClientRect()
    const title = view.container.querySelector('h1')!
    expect(Math.abs(wordBox.top + wordBox.height / 2 - middle(title))).toBeLessThanOrEqual(1)
  })

  it('is as tall with a parent crumb or an action as with neither', async () => {
    await page.viewport(390, 844)
    const height = (props: Parameters<typeof header>[0]) => {
      const view = header(props)
      const { height } = box(view.container.querySelector('header')!)
      view.unmount()
      return height
    }
    const alone = height({})
    expect(alone).toBe(53)
    expect(height({ crumbs: SECTION })).toBe(alone)
    expect(height({ primary: { label: 'New article', href: '#new' } })).toBe(alone)
  })
})
