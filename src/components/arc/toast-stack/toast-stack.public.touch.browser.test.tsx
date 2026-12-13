import { act, render, screen } from '@testing-library/react'
import { useEffect } from 'react'
import { expect, it } from 'vitest'
import { page } from 'vitest/browser'

import '../foundation.css'
import '../../../app/(frontend)/skin.css'
import '../../../app/(frontend)/public-theme.css'
import { ToastStack, ToastStackProvider, useToastStack, type ToastStackApi } from './toast-stack'

function Probe({ into }: { into: { current: ToastStackApi | null } }) {
  const api = useToastStack()
  useEffect(() => {
    into.current = api
  })
  return null
}

it('gives a finger 44px toast controls and still fits a 390 screen on the public site', async () => {
  await page.viewport(390, 844)
  expect(matchMedia('(pointer: coarse)').matches).toBe(true)
  const api: { current: ToastStackApi | null } = { current: null }
  render(
    <ToastStackProvider>
      <div data-site-frame="" />
      <Probe into={api} />
      <ToastStack />
    </ToastStackProvider>,
  )
  const label = 'Restore every change that this session had before you edited it'
  act(
    () =>
      void api.current!.toast({
        title: 'Saved the changes to the first session of the course',
        description: 'Everyone taking part hears about the new time and place a day before.',
        action: { label, onClick: () => {} },
        duration: Infinity,
      }),
  )
  const close = screen.getByRole('button', { name: 'Dismiss notification' })
  await expect.poll(() => close.getBoundingClientRect().height).toBe(44)
  expect(close.getBoundingClientRect().width).toBe(44)
  expect(
    screen.getByRole('button', { name: label }).getBoundingClientRect().height,
  ).toBeGreaterThanOrEqual(44)
  const box = close.getBoundingClientRect()
  expect(box.left).toBeGreaterThanOrEqual(0)
  expect(box.right).toBeLessThanOrEqual(window.innerWidth)
  const region = document.querySelector<HTMLElement>('[data-toast-region]')!
  expect(region.scrollWidth).toBeLessThanOrEqual(region.clientWidth + 1)
  const card = close.closest('[data-slot="card"]')!.getBoundingClientRect()
  expect(card.top).toBeLessThanOrEqual(box.top - 4)
})
