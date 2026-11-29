import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { IntlProvider } from '../../../testing/intl.test-utils'
import { FoldShell } from './fold-shell'
import { FoldProvider } from './fold-state'

describe('FoldShell in the server’s HTML', () => {
  it.each([
    [true, '--rail-fold:1'],
    [false, '--rail-fold:0'],
  ])('is already at the cookie’s end (folded: %s)', (folded, value) => {
    const html = renderToString(
      <IntlProvider locale="en">
        <FoldProvider folded={folded} accountId={7}>
          <FoldShell>x</FoldShell>
        </FoldProvider>
      </IntlProvider>,
    )
    expect(html).toContain(value)
    expect(html).not.toContain('data-fold-moving')
  })
})
