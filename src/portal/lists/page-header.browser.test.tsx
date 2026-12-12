import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'

import '../../components/arc/foundation.css'
import '../../app/(frontend)/skin.css'
import '../theme/tokens.css'
import { IntlProvider } from '../../../testing/intl.test-utils'
import { FoldProvider } from '../nav/fold-state'
import { GreetingHeading } from '../home/greeting-heading'
import { PortalHomeHeader, PortalPageHeader } from './page-header'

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
    const { container } = header({ primary: PRIMARY })
    const h1 = container.querySelector('h1')!
    expect(getComputedStyle(h1).fontSize).toBe('13px')
    expect(getComputedStyle(h1).fontWeight).toBe('500')
    expect(box(container.querySelector('header')!).height).toBe(53)
    for (const action of container.querySelectorAll('button, a[href^="/admin"]')) {
      expect(box(action).height).toBe(32)
      expect(getComputedStyle(action).borderRadius).toBe('2px')
    }
  })

  it('puts its filters in row one after the count: they take the room left and scroll, never the title', async () => {
    await page.viewport(900, 800)
    const chips = Array.from({ length: 12 }, (_, index) => (
      <button key={index} type="button" style={{ flex: 'none', inlineSize: 96 }}>
        Filter {index}
      </button>
    ))
    const { container } = header({
      meta: '24 articles',
      primary: PRIMARY,
      filters: (
        <div role="group" aria-label="Filters" style={{ display: 'flex', overflowX: 'auto' }}>
          {chips}
        </div>
      ),
    })
    const group = container.querySelector<HTMLElement>('[role="group"]')!
    const [row, title, count, action] = [
      container.querySelector('header')!,
      container.querySelector('h1')!,
      container.querySelector('p')!,
      container.querySelector('a[href^="/admin"]')!,
    ].map(box)
    expect(row!.height).toBe(53)
    expect(box(group).left).toBeGreaterThanOrEqual(count!.right)
    expect(box(group).right).toBeLessThanOrEqual(action!.left)
    expect(group.scrollWidth).toBeGreaterThan(group.clientWidth)
    expect(title!.width).toBeGreaterThanOrEqual(container.querySelector('h1')!.scrollWidth - 1)
  })

  it('below 600px drops the count and names its icon actions', async () => {
    await page.viewport(390, 800)
    const view = header({
      primary: { ...PRIMARY, icon: <svg width={16} height={16} /> },
      meta: '24 articles',
    })
    const action = view.getByRole('link', { name: 'New article' })
    expect(box(action).width).toBe(32)
    expect(box(action).height).toBe(32)
    expect(getComputedStyle(view.getByText('24 articles')).display).toBe('none')
  })

  it('below 600px is one 36px path row, with a crumb, an action and a count', async () => {
    await page.viewport(390, 800)
    const view = header({
      crumbs: [{ label: 'Courses', href: '#courses' }],
      primary: { ...PRIMARY, icon: <svg width={16} height={16} /> },
      meta: '24 articles',
    })
    expect(box(view.container.querySelector('header > div')!).height).toBe(36)
    expect(box(view.container.querySelector('header')!).height).toBe(37)
  })

  it('from 600px up keeps the 52px row', async () => {
    await page.viewport(600, 800)
    const view = header({ meta: '24 articles' })
    expect(box(view.container.querySelector('header > div')!).height).toBe(52)
  })

  it('mirrors the chevron in right to left', async () => {
    await page.viewport(1440, 800)
    document.documentElement.dir = 'rtl'
    const { container } = header()
    expect(getComputedStyle(container.querySelector('li > svg')!).transform).toBe(
      'matrix(-1, 0, 0, 1, 0, 0)',
    )
  })
})

const LONG = {
  en: 'An introduction to the political economy of memory in the twentieth century',
  ar: 'مدخل إلى الاقتصاد السياسي للذاكرة في القرن العشرين وما بعده من تحولات',
}

const shownPath = (container: HTMLElement) =>
  [...container.querySelectorAll('ol li > *')]
    .filter((part) => part.checkVisibility())
    .map((part) => (part.tagName === 'svg' ? '›' : part.textContent))

describe('PortalPageHeader path on a phone', () => {
  it('shows the title alone on a top-level page', async () => {
    await page.viewport(390, 800)
    const view = header({ title: 'Courses' })
    expect(shownPath(view.container)).toEqual(['Courses'])
    expect(view.queryByRole('link')).toBeNull()
  })

  for (const [locale, dir, section] of [
    ['en', 'ltr', 'Courses'],
    ['ar', 'rtl', 'المساقات'],
  ] as const)
    it(`shows Parent › Title on a document and cuts only the title (${locale})`, async () => {
      await page.viewport(390, 800)
      document.documentElement.dir = dir
      const view = render(
        <IntlProvider locale={locale}>
          <PortalPageHeader title={LONG[locale]} crumbs={[{ label: section, href: '#section' }]} />
        </IntlProvider>,
      )
      expect(shownPath(view.container)).toEqual([section, '›', LONG[locale]])
      const parent = view.getByRole('link', { name: section })
      const title = view.container.querySelector('h1')!
      expect(parent.scrollWidth).toBeLessThanOrEqual(parent.clientWidth)
      expect(title.scrollWidth).toBeGreaterThan(title.clientWidth)
      expect(getComputedStyle(title).display).toBe('block')
      expect(getComputedStyle(title).textOverflow).toBe('ellipsis')
      expect(box(title).left).toBeGreaterThanOrEqual(0)
      expect(box(title).right).toBeLessThanOrEqual(390)
    })

  it('keeps the whole path from 600px up', async () => {
    await page.viewport(768, 800)
    const { container } = header({ title: 'A course', crumbs: [{ label: 'Courses', href: '#c' }] })
    expect(shownPath(container)).toEqual(['Pigeon Tower', '›', 'Courses', '›', 'A course'])
  })
})

describe('PortalHomeHeader', () => {
  const home = () =>
    render(
      <IntlProvider locale="en">
        <FoldProvider folded accountId={1}>
          <PortalHomeHeader heading={<GreetingHeading greeting="Good evening, Sara" />} />
        </FoldProvider>
      </IntlProvider>,
    )

  it("has the heading as the page's one h1, with no path and a crisp bottom hairline", async () => {
    await page.viewport(1440, 800)
    const { container } = home()
    expect(container.querySelectorAll('h1')).toHaveLength(1)
    expect(container.querySelector('nav')).toBeNull()
    expect(getComputedStyle(container.querySelector('header')!).borderBlockEndWidth).toBe('1px')
  })

  it('shows the eyebrow on desktop and hides it in the thin 36px phone row', async () => {
    await page.viewport(1440, 800)
    const desktop = render(
      <IntlProvider locale="en">
        <FoldProvider folded accountId={1}>
          <PortalHomeHeader
            eyebrow="Tue · 08 Dec · Cairo"
            heading={<GreetingHeading greeting="Good evening, Sara" />}
          />
        </FoldProvider>
      </IntlProvider>,
    )
    expect(desktop.getByText('Tue · 08 Dec · Cairo')).toBeVisible()
    desktop.unmount()

    await page.viewport(390, 800)
    const phone = render(
      <IntlProvider locale="en">
        <FoldProvider folded accountId={1}>
          <PortalHomeHeader
            eyebrow="Tue · 08 Dec · Cairo"
            heading={<GreetingHeading greeting="Good evening, Sara" />}
          />
        </FoldProvider>
      </IntlProvider>,
    )
    expect(getComputedStyle(phone.getByText('Tue · 08 Dec · Cairo')).display).toBe('none')
    expect(phone.container.querySelector('header')!.getBoundingClientRect().height).toBe(36)
  })

  it('shows the sidebar toggle from 700 to 899px only, and it opens the rail', async () => {
    const toggle = () => document.querySelector<HTMLElement>('[data-portal-header-toggle]')!
    await page.viewport(768, 800)
    const view = home()
    expect(toggle().checkVisibility()).toBe(true)
    expect(toggle().getAttribute('aria-expanded')).toBe('false')
    toggle().click()
    await expect.poll(() => toggle().getAttribute('aria-expanded')).toBe('true')
    view.unmount()
    for (const width of [390, 1440]) {
      await page.viewport(width, 800)
      home()
      expect(toggle().checkVisibility()).toBe(false)
      cleanup()
    }
  })

  it('keeps the thin 36px row on a phone', async () => {
    await page.viewport(390, 800)
    const { container } = home()
    expect(container.querySelector('header')!.getBoundingClientRect().height).toBe(36)
  })

  it('sits where every other page’s header row does on a phone, in the shell’s gutter', async () => {
    await page.viewport(390, 800)
    const inShellGutter = (child: React.ReactNode, gutter: number) => (
      <div style={{ '--portal-gutter': `${gutter}px`, padding: gutter } as React.CSSProperties}>
        {child}
      </div>
    )
    const other = render(
      <IntlProvider locale="en">
        {inShellGutter(<PortalPageHeader title="Courses" />, 16)}
      </IntlProvider>,
    )
    const otherTop = box(other.container.querySelector('header')!).top
    other.unmount()
    const { container } = render(
      <IntlProvider locale="en">
        <FoldProvider folded accountId={1}>
          {inShellGutter(
            <PortalHomeHeader heading={<GreetingHeading greeting="Good evening, Sara" />} />,
            0,
          )}
        </FoldProvider>
      </IntlProvider>,
    )
    const top = box(container.querySelector('header')!).top
    expect(top).toBe(0)
    expect(top).toBe(otherTop)
  })
})
