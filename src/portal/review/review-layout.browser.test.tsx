import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'

import '../../components/arc/foundation.css'
import '../theme/tokens.css'
import { ReviewLayout } from './review-layout'
import styles from './review.module.css'

afterEach(cleanup)

const tallPane = (
  <ReviewLayout
    view="pane"
    listLabel="List"
    paneLabel="Pane"
    list={<p>List</p>}
    pane={
      <article className={styles.pane}>
        <div style={{ blockSize: 2400 }} />
        <div className={styles.actions} data-review-actions>
          <button type="button">Decide</button>
        </div>
      </article>
    }
  />
)

describe('To review layout', () => {
  it('on a phone the decision bar sticks to the bottom edge of the screen', async () => {
    await page.viewport(390, 700)
    window.scrollTo(0, 0)
    const view = render(tallPane)
    const bar = view.container.querySelector<HTMLElement>('[data-review-actions]')!
    await expect.poll(() => bar.getBoundingClientRect().bottom).toBeLessThanOrEqual(700)
    expect(bar.getBoundingClientRect().bottom).toBeGreaterThan(600)
  })

  it('from 700 px the pane scrolls inside its column and the buttons end the pane, not a bar over it', async () => {
    await page.viewport(1440, 900)
    const view = render(tallPane)
    const bar = view.container.querySelector<HTMLElement>('[data-review-actions]')!
    const column = view.container.querySelector<HTMLElement>('[data-review-column="pane"]')!
    expect(getComputedStyle(bar).position).toBe('static')
    expect(bar.getBoundingClientRect().top).toBeGreaterThan(column.getBoundingClientRect().bottom)
    bar.scrollIntoView({ block: 'end' })
    await expect
      .poll(() => bar.getBoundingClientRect().bottom)
      .toBeLessThanOrEqual(column.getBoundingClientRect().bottom + 1)
  })

  it('on a phone the toasts sit above the decision bar, whatever offset the Undo all bar set', async () => {
    await page.viewport(390, 700)
    const root = document.documentElement.style
    root.setProperty('--review-actions-block-size', '120px')
    root.setProperty('--pending-bar-block-size', '60px')
    root.setProperty('--toast-stack-offset', '60px')
    try {
      const view = render(tallPane)
      const probe = document.createElement('div')
      probe.style.cssText = 'position: fixed; bottom: var(--toast-stack-offset, 0px)'
      view.container.append(probe)
      expect(getComputedStyle(probe).bottom).toBe('180px')
      cleanup()
      const bare = document.createElement('div')
      bare.style.cssText = 'position: fixed; bottom: var(--toast-stack-offset, 0px)'
      document.body.append(bare)
      expect(getComputedStyle(bare).bottom).toBe('60px')
      bare.remove()
    } finally {
      for (const name of [
        '--review-actions-block-size',
        '--pending-bar-block-size',
        '--toast-stack-offset',
      ])
        root.removeProperty(name)
    }
  })
})
