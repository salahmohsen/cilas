import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import '../foundation.css'
import { contrastOf } from '../../../../testing/contrast.test-utils'
import { Kbd, ShortcutKeys } from './kbd'

afterEach(() => {
  cleanup()
  document.documentElement.removeAttribute('dir')
  document.documentElement.removeAttribute('data-theme')
})

const capsOf = (name: string) => [...screen.getByRole('img', { name }).querySelectorAll('kbd')]

describe('ShortcutKeys', () => {
  it.each([
    ['mac', 'Command Backslash', ['⌘', '\\']],
    ['other', 'Control Backslash', ['Ctrl', '\\']],
  ] as const)('draws one cap per key on %s and names the keys aloud', (platform, name, labels) => {
    render(<ShortcutKeys shortcut="mod+\" platform={platform} />)
    expect(capsOf(name).map((cap) => cap.textContent)).toEqual(labels)
  })

  it.each(['ltr', 'rtl'])('keeps the caps left to right on a %s page', (dir) => {
    document.documentElement.dir = dir
    render(
      <p>
        اضغط <ShortcutKeys shortcut="mod+k" platform="other" /> للبحث
      </p>,
    )
    const [first, second] = capsOf('Control K').map((cap) => cap.getBoundingClientRect())
    expect(first!.right).toBeLessThanOrEqual(second!.left)
  })
})

describe('Kbd', () => {
  it.each(['light', 'dark'])('reads at 4.5:1 in the %s theme', (theme) => {
    document.documentElement.dataset.theme = theme
    const { container } = render(<Kbd>Esc</Kbd>)
    const cap = within(container).getByText('Esc')
    expect(cap.tagName).toBe('KBD')
    expect(contrastOf(cap)).toBeGreaterThanOrEqual(4.5)
  })

  it('has a smaller size', () => {
    render(
      <>
        <Kbd>A</Kbd>
        <Kbd size="sm">B</Kbd>
      </>,
    )
    expect(screen.getByText('B').getBoundingClientRect().height).toBeLessThan(
      screen.getByText('A').getBoundingClientRect().height,
    )
  })
})
