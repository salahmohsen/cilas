import { afterEach, describe, expect, it } from 'vitest'

import '@/components/arc/foundation.css'

const root = document.documentElement
const lang = root.lang
afterEach(() => {
  root.lang = lang
})

const px = (token: string) => {
  const probe = document.body.appendChild(document.createElement('div'))
  probe.style.cssText = `position:absolute;inline-size:var(${token})`
  const width = probe.getBoundingClientRect().width
  probe.remove()
  return width
}

const TEXT = ['--text-2xs', '--text-xs', '--text-sm', '--text-base', '--text-lg']
const SHARED = [
  '--control-height-sm',
  '--control-height-md',
  '--control-height-lg',
  '--space-1',
  '--space-3',
  '--radius-control',
]

describe('the type scale', () => {
  it('reads 11, 12, 13, 15 and 18px with 32px controls', () => {
    root.lang = 'en'
    expect(TEXT.map(px)).toEqual([11, 12, 13, 15, 18])
    expect(px('--control-height-sm')).toBe(32)
    expect(px('--control-height-md')).toBe(40)
  })

  it('reads one pixel larger in Arabic, with the same controls and spacing', () => {
    root.lang = 'en'
    const english = { text: TEXT.map(px), shared: SHARED.map(px) }
    root.lang = 'ar'
    expect(TEXT.map(px)).toEqual(english.text.map((size) => size + 1))
    expect(SHARED.map(px)).toEqual(english.shared)
  })
})
