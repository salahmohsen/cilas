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
        <section className={styles.actions} data-review-actions>
          <button type="button">Decide</button>
        </section>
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

  it('from 700 px the pane scrolls inside its column and the bar sticks to its bottom', async () => {
    await page.viewport(1440, 900)
    const view = render(tallPane)
    const bar = view.container.querySelector<HTMLElement>('[data-review-actions]')!
    const column = view.container.querySelector<HTMLElement>('[data-review-column="pane"]')!
    await expect
      .poll(() => bar.getBoundingClientRect().bottom)
      .toBeLessThanOrEqual(column.getBoundingClientRect().bottom + 1)
    expect(bar.getBoundingClientRect().bottom).toBeGreaterThan(column.getBoundingClientRect().top)
  })
})
