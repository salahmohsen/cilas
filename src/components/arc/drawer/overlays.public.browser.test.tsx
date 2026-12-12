import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'

import '../foundation.css'
import '../../../app/(frontend)/skin.css'
import { BottomSheet } from '../bottom-sheet/bottom-sheet'
import { Dialog, DialogContent, DialogTrigger } from '../dialog/dialog'
import { Drawer, DrawerContent, DrawerTrigger } from './drawer'

const HAIRLINE = 'rgb(218, 217, 214)'

afterEach(() => {
  document.documentElement.removeAttribute('data-theme')
})

const scrimOf = () =>
  [...document.body.querySelectorAll<HTMLElement>('[data-state="open"]')].find(
    (el) => el.getAttribute('role') !== 'dialog' && getComputedStyle(el).position === 'fixed',
  )!

describe('overlays under the shared skin', () => {
  it('a dialog is a square panel on a hairline over a plain scrim, and Escape returns focus', async () => {
    render(
      <Dialog>
        <DialogTrigger>Open</DialogTrigger>
        <DialogContent title="Rename">Body</DialogContent>
      </Dialog>,
    )
    const trigger = page.getByRole('button', { name: 'Open' })
    await trigger.click()
    const dialog = getComputedStyle(await screen.findByRole('dialog', { name: 'Rename' }))
    expect(dialog.borderTopLeftRadius).toBe('0px')
    expect(dialog.borderTopColor).toBe(HAIRLINE)
    expect(dialog.boxShadow).toBe('none')
    const scrim = getComputedStyle(scrimOf())
    expect(scrim.backdropFilter).toBe('none')
    expect(scrim.backgroundColor).not.toBe('rgba(0, 0, 0, 0)')

    await userEvent.keyboard('{Escape}')
    await expect.poll(() => screen.queryByRole('dialog')).toBeNull()
    await expect.element(trigger).toHaveFocus()
  })

  it.each([
    [1440, 'right'],
    [390, 'right'],
    [1440, 'left'],
  ] as const)(
    'a %ipx %s drawer has a square free edge, no blur and a hairline',
    async (width, side) => {
      await page.viewport(width, 800)
      render(
        <Drawer>
          <DrawerTrigger>Details</DrawerTrigger>
          <DrawerContent title="Session" side={side}>
            Body
          </DrawerContent>
        </Drawer>,
      )
      await page.getByRole('button', { name: 'Details' }).click()
      const drawer = getComputedStyle(await screen.findByRole('dialog', { name: 'Session' }))
      for (const corner of [drawer.borderTopLeftRadius, drawer.borderTopRightRadius]) {
        expect(corner).toBe('0px')
      }
      expect(side === 'right' ? drawer.borderLeftColor : drawer.borderRightColor).toBe(HAIRLINE)
      expect(drawer.boxShadow).toBe('none')
      expect(getComputedStyle(scrimOf()).backdropFilter).toBe('none')
    },
  )

  it('a bottom sheet has a square close button, its grabber stays round', async () => {
    await page.viewport(390, 800)
    render(
      <BottomSheet open title="Filters" onOpenChange={() => {}}>
        Body
      </BottomSheet>,
    )
    const sheet = await screen.findByRole('dialog', { name: 'Filters' })
    expect(getComputedStyle(sheet).borderTopColor).toBe(HAIRLINE)
    const close = screen.getByRole('button', { name: /close/i })
    expect(getComputedStyle(close).borderTopLeftRadius).toBe('2px')
    expect(close.getBoundingClientRect().height).toBeGreaterThanOrEqual(24)
  })
})
