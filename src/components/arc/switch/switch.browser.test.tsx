import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { page } from 'vitest/browser'

import '../foundation.css'
import { Switch } from './switch'

afterEach(() => {
  cleanup()
  document.documentElement.removeAttribute('dir')
})

it('in an English form on an Arabic page, its hidden form input does not scroll the page sideways', async () => {
  await page.viewport(360, 640)
  document.documentElement.dir = 'rtl'
  render(
    <form dir="ltr" style={{ inlineSize: '100%' }}>
      <Switch label="Remind me" name="remind" />
    </form>,
  )
  await screen.findByRole('switch', { name: 'Remind me' })
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth)
})
