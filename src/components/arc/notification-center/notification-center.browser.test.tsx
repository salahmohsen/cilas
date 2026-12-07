import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { page } from 'vitest/browser'

import '../foundation.css'
import '../../../app/(frontend)/skin.css'
import '../../../app/(frontend)/public-theme.css'
import { NotificationCenter, type NotificationItem } from './notification-center'
import styles from './notification-center.module.css'

afterEach(() => {
  cleanup()
  document.documentElement.removeAttribute('dir')
})

const panelOf = async () =>
  vi.waitFor(() => {
    const found = document.querySelector<HTMLElement>('[role="dialog"]')
    if (!found) throw new Error('the panel is not open')
    return found
  })

const LONG_LATIN = 'Quarterly review of the editorial calendar and the reading group schedule'

const item = (title: string) =>
  ({ id: '1', title, description: title, time: '2m' }) satisfies NotificationItem

const titleOf = async (dir: 'rtl' | 'ltr', title: string) => {
  await page.viewport(390, 800)
  document.documentElement.setAttribute('dir', dir)
  render(<NotificationCenter notifications={[item(title)]} open />)
  const strong = await vi.waitFor(() => {
    const found = document.querySelector<HTMLElement>('[role="dialog"] strong')
    if (!found) throw new Error('the panel is not open')
    return found
  })
  return strong
}

const firstCharVisible = (strong: HTMLElement) => {
  const text = strong.querySelector('bdi')?.firstChild ?? strong.firstChild!
  const range = document.createRange()
  range.setStart(text, 0)
  range.setEnd(text, 1)
  const char = range.getBoundingClientRect()
  const box = strong.getBoundingClientRect()
  return char.left >= box.left - 0.5 && char.right <= box.right + 0.5
}

describe('NotificationCenter titles', () => {
  it.each(['rtl', 'ltr'] as const)(
    'a Latin title that overflows keeps its first letter in view (%s page)',
    async (dir) => {
      const strong = await titleOf(dir, LONG_LATIN)
      expect(strong.scrollWidth).toBeGreaterThan(strong.clientWidth)
      expect(firstCharVisible(strong)).toBe(true)
    },
  )

  it('an Arabic title that overflows keeps its first letter in view (rtl page)', async () => {
    const strong = await titleOf(
      'rtl',
      'مراجعة فصلية لتقويم التحرير ومجموعة القراءة وجدول الاجتماعات',
    )
    expect(strong.scrollWidth).toBeGreaterThan(strong.clientWidth)
    expect(firstCharVisible(strong)).toBe(true)
  })
})

describe('NotificationCenter layout', () => {
  it.each(['rtl', 'ltr'] as const)(
    'indents the details from the start edge (%s page)',
    async (dir) => {
      document.documentElement.setAttribute('dir', dir)
      render(<NotificationCenter notifications={[item('Review requested')]} open />)
      fireEvent.click(
        await screen.findByRole('button', { name: /^Review requested.*Show details$/ }),
      )
      const details = await vi.waitFor(() => {
        const found = document.querySelector<HTMLElement>(`.${styles.details}`)
        if (!found) throw new Error('no details')
        return found
      })
      const style = getComputedStyle(details)
      const [start, end] =
        dir === 'rtl'
          ? [style.paddingRight, style.paddingLeft]
          : [style.paddingLeft, style.paddingRight]
      expect([start, end]).toEqual(['47px', '0px'])
      expect(
        getComputedStyle(screen.getByRole('button', { name: /Show details|Hide details/ }))
          .textAlign,
      ).toBe('start')
    },
  )

  it('is square, flat and on a hairline on the public site and in the portal; only the public site has the start-edge unread bar', async () => {
    document.documentElement.setAttribute('dir', 'rtl')
    const frame = render(<div data-site-frame="" />)
    const { unmount } = render(
      <NotificationCenter notifications={[item('Review requested')]} open />,
    )
    const panel = getComputedStyle(await panelOf())
    expect(panel.borderTopLeftRadius).toBe('2px')
    expect(panel.boxShadow).toBe('none')
    expect(panel.borderTopColor).toBe('rgb(218, 217, 214)')
    const row = document.querySelector<HTMLElement>(`.${styles.item}`)!
    const bar = getComputedStyle(row, '::before')
    expect(bar.width).toBe('2px')
    expect(bar.right).toBe('0px')
    expect(getComputedStyle(document.querySelector(`.${styles.unreadDot}`)!).display).toBe('none')
    unmount()
    frame.unmount()

    render(<NotificationCenter notifications={[item('Review requested')]} open />)
    const portal = getComputedStyle(await panelOf())
    expect(portal.borderTopLeftRadius).toBe('2px')
    expect(portal.boxShadow).toBe('none')
    expect(portal.borderTopColor).toBe('rgb(218, 217, 214)')
    expect(
      getComputedStyle(document.querySelector<HTMLElement>(`.${styles.item}`)!, '::before').width,
    ).not.toBe('2px')
  })
})
