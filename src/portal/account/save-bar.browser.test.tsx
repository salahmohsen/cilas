import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'

import '../../components/arc/foundation.css'
import '../../app/(frontend)/skin.css'
import settings from '../../components/settings/settings-shell.module.css'
import account from './account-page.module.css'

afterEach(() => {
  cleanup()
  document.documentElement.style.removeProperty('--portal-bottom-inset')
})

const bottom = () => {
  const view = render(
    <div className={account.page}>
      <div className={settings.barWrap} />
    </div>,
  )
  return getComputedStyle(view.container.querySelector(`.${settings.barWrap}`)!).insetBlockEnd
}

describe('the settings save bar on a phone', () => {
  it('floats 16px above the portal bar room, so the home indicator is counted once', async () => {
    await page.viewport(390, 800)
    document.documentElement.style.setProperty('--portal-bottom-inset', '120px')
    expect(bottom()).toBe('136px')
  })

  it('keeps its own 16px edge room outside the portal bar', async () => {
    await page.viewport(1280, 800)
    expect(bottom()).toBe('16px')
  })
})

describe('the settings save bar', () => {
  it('sits flat: square, on the page ground in a hairline, with no shadow', async () => {
    await page.viewport(1280, 800)
    const view = render(
      <div className={settings.barWrap}>
        <div className={settings.bar} />
      </div>,
    )
    const bar = getComputedStyle(view.container.querySelector(`.${settings.bar}`)!)
    expect(bar.boxShadow).toBe('none')
    expect(bar.borderTopLeftRadius).toBe('0px')
    expect(bar.borderTopColor).toBe('rgb(218, 217, 214)')
    expect(bar.backgroundColor).toBe('rgb(253, 253, 252)')
  })
})
