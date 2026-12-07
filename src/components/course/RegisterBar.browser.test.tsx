import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { page } from 'vitest/browser'

import '../arc/foundation.css'
import '../../app/(frontend)/styles.css'
import { RegisterBar } from './RegisterBar'

const offset = () => document.documentElement.style.getPropertyValue('--toast-stack-offset')

afterEach(() => {
  cleanup()
  window.scrollTo(0, 0)
  document.documentElement.style.removeProperty('--toast-stack-offset')
})

it('lifts toasts over the bottom bar while it shows, then gives the old room back', async () => {
  await page.viewport(390, 700)
  document.documentElement.style.setProperty('--toast-stack-offset', '7px')
  const { unmount } = render(
    <>
      <button id="apply" type="button">
        Apply
      </button>
      <div style={{ height: 3000 }} />
      <RegisterBar
        applyLabel="Apply"
        applyUrl="/apply"
        primaryIds={['apply']}
        status="Open"
        variant="bar"
      />
    </>,
  )
  expect(offset()).toBe('7px')

  window.scrollTo(0, 1000)
  const bar = document.querySelector<HTMLElement>('.course-register')!
  await expect.poll(offset).toBe(`${bar.getBoundingClientRect().height}px`)
  expect(bar.getBoundingClientRect().height).toBeGreaterThan(40)

  window.scrollTo(0, 0)
  await expect.poll(offset).toBe('7px')

  window.scrollTo(0, 1000)
  await expect.poll(offset).not.toBe('7px')
  unmount()
  expect(offset()).toBe('7px')
})
