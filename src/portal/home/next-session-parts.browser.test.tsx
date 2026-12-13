import { cleanup } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'

import '@/components/arc/foundation.css'

import { IntlProvider } from '../../../testing/intl.test-utils'
import { renderWithNavigation } from '../../../testing/navigation.test-utils'
import styles from './home.module.css'
import { NextSessionCard } from './next-session-card'

afterEach(cleanup)

const at = (key: string) => ({
  key,
  title: `${key} course with a long name`,
  sessionTitle: `Session title of ${key}, long enough to wrap`,
  date: '2034-10-05',
  start: '17:30',
  link: { href: `/en/tower/course/${key}`, opens: 'room' as const },
})

const mount = async (width: number, keys: string[]) => {
  await page.viewport(width + 40, 900)
  const [first, ...rest] = keys.map(at) as [ReturnType<typeof at>, ...ReturnType<typeof at>[]]
  const { container } = renderWithNavigation(
    <IntlProvider locale="en">
      <div style={{ inlineSize: width }}>
        <NextSessionCard
          group={[first, ...rest]}
          reach="cilas"
          view="admin"
          browse={false}
          locale="en"
        />
      </div>
    </IntlProvider>,
  )
  return [...container.querySelector(`.${styles.nextParts}`)!.children] as HTMLElement[]
}

const columnsOf = (parts: HTMLElement[]) => new Set(parts.map((part) => part.offsetLeft)).size

describe('the Next tile in parts', () => {
  it.each([
    [447, ['a', 'b'], 1],
    [448, ['a', 'b'], 2],
    [639, ['a', 'b', 'c'], 1],
    [640, ['a', 'b', 'c'], 3],
  ])('at %ipx draws %j in %i column(s)', async (width, keys, columns) => {
    expect(columnsOf(await mount(width, keys))).toBe(columns)
  })

  it('draws balanced architectural columns side by side with un-scrimmed cover plates', async () => {
    const wide = await mount(640, ['a', 'b', 'c'])
    expect(new Set(wide.map((part) => Math.round(part.getBoundingClientRect().top))).size).toBe(1)
    expect(columnsOf(wide)).toBe(3)
    expect(new Set(wide.map((part) => Math.round(part.getBoundingClientRect().height))).size).toBe(
      1,
    )
    expect(wide[0]!.getBoundingClientRect().height).toBeGreaterThanOrEqual(180)
    for (const part of wide) {
      expect(part.querySelector('img')).not.toBeNull()
      expect(part.querySelector('[class*="scrim"]')).toBeNull()
    }
    cleanup()
    const narrow = await mount(390, ['a', 'b'])
    expect(narrow[0]!.getBoundingClientRect().bottom).toBeLessThanOrEqual(
      narrow[1]!.getBoundingClientRect().top + 1,
    )
  })

  it.each([
    [390, ['a', 'b']],
    [448, ['a', 'b']],
    [640, ['a', 'b', 'c']],
  ])('clips no text at %ipx', async (width, keys) => {
    for (const part of await mount(width, keys)) {
      const box = part.getBoundingClientRect()
      expect(part.scrollHeight).toBeLessThanOrEqual(Math.ceil(box.height))
      for (const text of part.querySelectorAll('time, span'))
        expect(text.getBoundingClientRect().right).toBeLessThanOrEqual(box.right + 0.5)
    }
  })

  it('gives each part its own focus ring', async () => {
    await mount(640, ['a', 'b', 'c'])
    await userEvent.tab()
    for (const name of ['a', 'b', 'c']) {
      expect(document.activeElement).toHaveAttribute('href', `/en/tower/course/${name}`)
      expect(getComputedStyle(document.activeElement!).outlineStyle).not.toBe('none')
      await userEvent.tab()
    }
  })
})
