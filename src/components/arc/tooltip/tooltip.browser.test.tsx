import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'

import '../foundation.css'
import { Tooltip } from './tooltip'

const LONG = {
  en: 'This session moved to the second floor, and the reading list for it changed as well.',
  ar: 'انتقلت هذه الجلسة إلى الطابق الثاني، وتغيّرت قائمة القراءة الخاصة بها أيضًا.',
}

afterEach(() => {
  cleanup()
  document.documentElement.removeAttribute('dir')
})

describe.each([
  { locale: 'en', dir: 'ltr' },
  { locale: 'ar', dir: 'rtl' },
] as const)('the tooltip ($locale)', ({ locale, dir }) => {
  it('draws 12px text that wraps onto whole lines', async () => {
    await page.viewport(1280, 800)
    document.documentElement.dir = dir
    render(
      <div lang={locale} style={{ padding: 160 }}>
        <Tooltip content={LONG[locale]} open>
          <button type="button">About</button>
        </Tooltip>
      </div>,
    )
    const bubble = await screen.findByRole('tooltip', { hidden: true })
    const style = getComputedStyle(bubble)
    expect(style.fontSize).toBe('12px')
    expect(style.padding).toBe('8px 12px')
    const lineHeight = parseFloat(style.lineHeight)
    expect(lineHeight).toBeGreaterThanOrEqual(12 * 1.4)
    await waitFor(() => {
      const lines = [...bubble.querySelectorAll('span')].at(-1)!
      expect(lines.offsetHeight).toBeGreaterThanOrEqual(2 * lineHeight - 1)
      expect(lines.scrollWidth).toBeLessThanOrEqual(lines.clientWidth + 1)
      expect(lines.offsetWidth).toBeLessThanOrEqual(bubble.clientWidth - 24)
    })
  })
})
