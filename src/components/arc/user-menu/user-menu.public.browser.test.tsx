import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { page } from 'vitest/browser'

import '../foundation.css'
import '../../../app/(frontend)/public-theme.css'
import { UserMenu } from './user-menu'

afterEach(() => {
  cleanup()
  document.documentElement.removeAttribute('dir')
  document.documentElement.removeAttribute('data-theme')
})

const user = { name: 'Nour Haddad', email: 'nour@cilas.test', plan: 'Member' }

const mount = (site: boolean) => {
  render(
    <>
      {site ? <div data-site-frame="" /> : <div data-portal-shell="" />}
      <UserMenu
        user={user}
        items={[{ label: 'Profile' }, { label: 'Settings' }]}
        defaultOpen
        status="available"
      />
    </>,
  )
  return vi.waitFor(() => {
    const found = document.querySelector<HTMLElement>('[role="menu"]')
    if (!found) throw new Error('the menu is not open')
    return found
  })
}

describe('UserMenu on the public site', () => {
  it('is square, flat and on a hairline, with a round portrait; the Portal keeps Arc', async () => {
    await page.viewport(1280, 800)
    const panelEl = await mount(true)
    const panel = getComputedStyle(panelEl)
    expect(panel.borderTopLeftRadius).toBe('2px')
    expect(panel.boxShadow).toBe('none')
    expect(panel.borderTopWidth).toBe('1px')
    expect(panel.borderTopColor).toBe('rgb(218, 217, 214)')
    expect(panel.textAlign).toBe('start')
    expect(getComputedStyle(within(panelEl).getByText('NH')).borderTopLeftRadius).not.toBe('2px')
    const item = screen.getByRole('menuitem', { name: 'Profile' })
    expect(getComputedStyle(item).borderTopLeftRadius).toBe('2px')
    expect(getComputedStyle(item).textAlign).toBe('start')
    expect(getComputedStyle(screen.getByText('Member')).borderTopLeftRadius).toBe('2px')
    cleanup()

    const arc = getComputedStyle(await mount(false))
    expect(arc.borderTopLeftRadius).not.toBe('2px')
    expect(arc.boxShadow).not.toBe('none')
    expect(
      getComputedStyle(screen.getByRole('menuitem', { name: 'Profile' })).borderTopLeftRadius,
    ).not.toBe('2px')
  })

  it('takes the dark ground', async () => {
    document.documentElement.setAttribute('data-theme', 'dark')
    const panel = await mount(true)
    await expect.poll(() => getComputedStyle(panel).backgroundColor).toBe('rgb(17, 17, 16)')
  })

  it('keeps text at the start edge on a right-to-left page', async () => {
    document.documentElement.setAttribute('dir', 'rtl')
    const panel = await mount(true)
    expect(getComputedStyle(panel).textAlign).toBe('start')
    expect(getComputedStyle(screen.getByRole('menuitem', { name: 'Profile' })).textAlign).toBe(
      'start',
    )
  })

  it('rises as a flat bottom sheet on a narrow screen', async () => {
    await page.viewport(390, 800)
    const sheet = getComputedStyle(await mount(true))
    expect(sheet.borderTopLeftRadius).toBe('2px')
    expect(sheet.borderBottomLeftRadius).toBe('0px')
    expect(sheet.boxShadow).toBe('none')
    expect(getComputedStyle(document.querySelector('[role="menu"] > span')!).height).toBe('2px')
  })
})
