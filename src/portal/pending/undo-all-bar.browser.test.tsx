import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'

import '../../components/arc/foundation.css'
import styles from './pending.module.css'

afterEach(cleanup)

const corners = (el: Element) => {
  const style = getComputedStyle(el)
  return [
    style.borderTopLeftRadius,
    style.borderTopRightRadius,
    style.borderBottomRightRadius,
    style.borderBottomLeftRadius,
  ]
}

describe('the undo-all bar corners', () => {
  it('keeps the bottom corners square on a phone, where it sits on the docked bar', async () => {
    await page.viewport(390, 800)
    const view = render(<div className={styles.bar} />)
    const [topLeft, topRight, ...bottom] = corners(view.container.firstElementChild!)
    expect(bottom).toEqual(['0px', '0px'])
    expect(topLeft).toBe(topRight)
  })

  it('keeps the bottom corners square when the bar is hidden and it sits on the screen edge', async () => {
    await page.viewport(390, 800)
    const view = render(
      <>
        <div data-portal-bar-hidden />
        <div className={styles.bar} />
      </>,
    )
    expect(corners(view.container.children[1]!).slice(2)).toEqual(['0px', '0px'])
  })

  it('keeps the bottom corners square on a wide screen, where it is docked', async () => {
    await page.viewport(1280, 800)
    const view = render(<div className={styles.bar} />)
    expect(corners(view.container.firstElementChild!).slice(2)).toEqual(['0px', '0px'])
  })
})
