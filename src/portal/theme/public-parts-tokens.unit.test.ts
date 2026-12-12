import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { type Context, tokenResolver, tokenText } from './contrast'

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')

const sheets = [
  read('../../components/arc/foundation.css'),
  read('../../app/(frontend)/skin.css'),
  read('./tokens.css'),
  read('../../app/(frontend)/public-theme.css'),
  read('../../app/(frontend)/styles.css'),
]

const context = (page: Context['page'], theme: Context['theme']) =>
  ({ page, theme, contrast: 'normal' }) satisfies Context
const hex = (page: Context['page'], theme: Context['theme'], token: string) =>
  tokenResolver(sheets, context(page, theme))(token).to('srgb').toString({ format: 'hex' })

describe("the public site's parts in the portal", () => {
  for (const theme of ['light', 'dark'] as const) {
    it(`resolves the parts' tokens to the portal's own skin (${theme})`, () => {
      expect(hex('spaces', theme, '--pub-rule')).toBe(hex('spaces', theme, '--border'))
      expect(hex('spaces', theme, '--pub-ink')).toBe(hex('spaces', theme, '--foreground'))
      expect(hex('spaces', theme, '--pub-surface')).toBe(hex('spaces', theme, '--background'))
      expect(hex('spaces', theme, '--pub-riso-cobalt')).toBe('#0057ff')
      expect(hex('spaces', theme, '--calendar-plum')).toBe(hex('public', theme, '--calendar-plum'))
    })
  }

  it('keeps the public theme to the public frame', () => {
    expect(tokenText(sheets, context('public', 'light'), '--page-max')).toBe('80rem')
    expect(tokenText(sheets, context('spaces', 'light'), '--page-max')).not.toBe('80rem')
    expect(hex('public', 'dark', '--border')).toBe('#222221')
    expect(hex('spaces', 'dark', '--border')).not.toBe('#222221')
    expect(hex('public', 'dark', '--pub-rule')).toBe('#222221')
  })
})
