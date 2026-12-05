import { act, cleanup } from '@testing-library/react'
import { hydrateRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'

import { IntlProvider } from '../../../testing/intl.test-utils'
import { FoldBeforePaint } from './fold-before-paint'
import { FoldShell } from './fold-shell'
import { FoldProvider } from './fold-state'

const tree = () => (
  <IntlProvider locale="en">
    <FoldProvider folded={false} accountId={7}>
      <FoldShell>
        <div data-portal-sidebar suppressHydrationWarning />
        <FoldBeforePaint />
      </FoldShell>
    </FoldProvider>
  </IntlProvider>
)

let root: Root | undefined
let host: HTMLElement

afterEach(() => {
  act(() => root?.unmount())
  root = undefined
  host.remove()
  cleanup()
})

const parse = async (width: number) => {
  await page.viewport(width, 800)
  host = document.body.appendChild(document.createElement('div'))
  host.innerHTML = renderToString(tree())
  const inert = host.querySelector('script')!
  const script = document.createElement('script')
  script.textContent = inert.textContent
  inert.replaceWith(script)
  return {
    shell: () => host.querySelector<HTMLElement>('[data-portal-shell]')!,
    sidebar: () => host.querySelector('[data-portal-sidebar]')!,
  }
}

describe('FoldBeforePaint', () => {
  it.each([700, 899])(
    'folds the rail at %ipx before React starts, and it stays folded',
    async (width) => {
      const { shell, sidebar } = await parse(width)
      expect(shell().style.getPropertyValue('--rail-fold')).toBe('1')
      expect(sidebar()).toHaveAttribute('data-folded', 'true')
      const errors: unknown[] = []
      await act(async () => {
        root = hydrateRoot(host, tree(), { onRecoverableError: (error) => errors.push(error) })
      })
      await act(
        () =>
          new Promise<void>((done) =>
            requestAnimationFrame(() => requestAnimationFrame(() => done())),
          ),
      )
      expect(errors).toEqual([])
      expect(shell().style.getPropertyValue('--rail-fold')).toBe('1')
    },
  )

  it.each([699, 900])('leaves the server’s rail at %ipx', async (width) => {
    const { shell, sidebar } = await parse(width)
    expect(shell().style.getPropertyValue('--rail-fold')).toBe('0')
    expect(sidebar()).not.toHaveAttribute('data-folded')
  })
})
