import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'

import '../../components/arc/foundation.css'
import '../../app/(frontend)/skin.css'
import '../theme/tokens.css'
import { IntlProvider } from '../../../testing/intl.test-utils'
import { ItemHeader } from './item-header'

const tailwindBorderBox = document.createElement('style')
tailwindBorderBox.textContent = '*, ::before, ::after { box-sizing: border-box; }'
document.head.append(tailwindBorderBox)

afterEach(cleanup)

const box = (el: Element) => el.getBoundingClientRect()

const mount = () =>
  render(
    <IntlProvider locale="en">
      <div
        style={
          {
            containerType: 'inline-size',
            containerName: 'one-inbox',
            '--one-inbox-back': 'inline-flex',
          } as React.CSSProperties
        }
      >
        <ItemHeader
          title="An item"
          position={{ at: 2, of: 9 }}
          details={{
            status: 'sent',
            ref: null,
            expanded: false,
            column: null,
            onPress: () => {},
            onIntent: () => {},
          }}
          onBack={() => {}}
          onPrevious={() => {}}
          onNext={() => {}}
        />
      </div>
    </IntlProvider>,
  )

describe('the open item header row under a finger', () => {
  it('is one 36px row, and the back button keeps its name and a 44px hit area', async () => {
    await page.viewport(390, 844)
    const view = mount()
    const row = view.container.querySelector('header > div')!
    expect(box(row).height).toBe(36)
    const back = view.getByRole('button', { name: 'Back to the list' })
    expect(box(back).height).toBe(32)
    const { left, top, width, height } = box(back)
    const [x, y] = [left + width / 2, top + height / 2]
    expect(document.elementFromPoint(x, top + height + 5)).toBe(back)
    expect(document.elementFromPoint(x, top + height + 8)).not.toBe(back)
    expect(width).toBeGreaterThanOrEqual(44)
    expect(document.elementFromPoint(left + 1, y)).toBe(back)
  })

  it('stays 52px or more from 600px up', async () => {
    await page.viewport(640, 844)
    const view = mount()
    expect(box(view.container.querySelector('header > div')!).height).toBeGreaterThanOrEqual(52)
  })
})
