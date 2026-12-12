import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { page } from 'vitest/browser'

import '../arc/foundation.css'
import '../../app/(frontend)/skin.css'
import shell from './settings-shell.module.css'
import parts from './settings-parts.module.css'

afterEach(cleanup)

const INK = 'rgb(33, 32, 28)'
const HAIRLINE = 'rgb(218, 217, 214)'
const CLEAR = 'rgba(0, 0, 0, 0)'

const tabs = () =>
  render(
    <div className={shell.layout}>
      <div role="tablist" className={shell.nav}>
        <button type="button" role="tab" aria-selected className={shell.tab} data-selected>
          Profile
        </button>
        <button type="button" role="tab" aria-selected={false} className={shell.tab}>
          Notifications
        </button>
      </div>
    </div>,
  ).container

it('the held tab is ink with a 2px ink mark on its start edge, and no tab has a fill', async () => {
  await page.viewport(1280, 800)
  const [held, other] = tabs().querySelectorAll<HTMLElement>('[role="tab"]')
  expect(getComputedStyle(held!).backgroundColor).toBe(CLEAR)
  expect(getComputedStyle(held!).color).toBe(INK)
  const mark = getComputedStyle(held!, '::before')
  expect(mark.borderInlineStartWidth).toBe('2px')
  expect(mark.borderInlineStartColor).toBe(INK)
  expect(getComputedStyle(other!, '::before').content).toBe('none')
})

it('on a phone the mark sits under the held tab', async () => {
  await page.viewport(390, 800)
  const [held] = tabs().querySelectorAll<HTMLElement>('[role="tab"]')
  const mark = getComputedStyle(held!, '::before')
  expect(mark.borderBlockEndWidth).toBe('2px')
  expect(mark.borderInlineStartWidth).toBe('0px')
})

it('settings rows are flat rows between hairlines, with no box', async () => {
  await page.viewport(1280, 800)
  const rows = render(
    <ul className={parts.rows}>
      <li className={parts.row}>One</li>
      <li className={parts.row}>Two</li>
    </ul>,
  ).container.querySelector('ul')!
  const box = getComputedStyle(rows)
  expect(box.borderTopColor).toBe(HAIRLINE)
  expect(box.borderLeftWidth).toBe('0px')
  expect(box.backgroundColor).toBe(CLEAR)
  expect(getComputedStyle(rows.children[1]!).borderTopColor).toBe(HAIRLINE)
})
