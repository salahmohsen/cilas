import { render, screen, within } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import { expect, it, onTestFinished } from 'vitest'
import { page, userEvent } from 'vitest/browser'

import ar from '../../../messages/ar.json'
import en from '../../../messages/en.json'
import '../arc/foundation.css'
import '../../app/(frontend)/styles.css'

// WARNING: import components after styles.css, as in production, or the CSS order flips and the style checks cannot fail.
const { ArticleActionRow } = await import('./article-action-row')
const { ShareBar } = await import('@/components/share-bar')
const { StudyWithAI } = await import('@/components/study-with-ai')

it.each([
  { locale: 'en', direction: 'ltr', messages: en },
  { locale: 'ar', direction: 'rtl', messages: ar },
])(
  'keeps the Share and AI actions reachable in a narrow sidebar ($locale)',
  async ({ locale, direction, messages }) => {
    await page.viewport(1440, 900)
    const path = `/${locale}/articles/reading`
    render(
      <NextIntlClientProvider locale={locale} messages={messages} timeZone="Africa/Cairo">
        <div dir={direction} style={{ width: 170 }}>
          <ArticleActionRow flush label={messages.Share.heading}>
            <ShareBar label={messages.Share.article} path={path} title="Reading" />
          </ArticleActionRow>
          <ArticleActionRow flush label={messages.Share.aiHeading}>
            <StudyWithAI kind="article" path={path} />
          </ArticleActionRow>
        </div>
      </NextIntlClientProvider>,
    )

    for (const label of [messages.Share.heading, messages.Share.aiHeading]) {
      const viewport = screen.getByRole('region', { name: label })
      const scrollArea = viewport.parentElement!
      const track = scrollArea.querySelector<HTMLElement>('[data-axis="x"]')!
      await expect.poll(() => track.hasAttribute('data-hidden')).toBe(false)
      expect(getComputedStyle(viewport).scrollbarWidth).toBe('none')
      expect(getComputedStyle(track).opacity).toBe('0')
      expect(viewport.clientWidth).toBe(170)

      const toolbar = within(viewport).getByRole('toolbar')
      await expect.poll(() => getComputedStyle(toolbar).borderTopWidth).toBe('0px')
      const group = getComputedStyle(toolbar)
      expect(group.borderTopLeftRadius).toBe('0px')
      expect(group.padding).toBe('0px')
      expect(group.backgroundColor).toBe('rgba(0, 0, 0, 0)')
      await expect.poll(() => viewport.getBoundingClientRect().height).toBe(44)
      const buttons = within(toolbar).getAllByRole('button')
      for (const button of buttons) {
        await expect.poll(() => button.getBoundingClientRect().height).toBe(44)
        expect(getComputedStyle(button).borderTopLeftRadius).toBe('0px')
      }

      viewport.scrollLeft = direction === 'rtl' ? -viewport.scrollWidth : viewport.scrollWidth
      await expect.poll(() => Math.abs(viewport.scrollLeft)).toBeGreaterThan(0)
      const endAction = within(viewport).getAllByRole('button').at(-1)!
      const bounds = viewport.getBoundingClientRect()
      const action = endAction.getBoundingClientRect()
      expect(action.left).toBeGreaterThanOrEqual(bounds.left - 1)
      expect(action.right).toBeLessThanOrEqual(bounds.right + 1)
      await expect
        .poll(() => {
          const row = toolbar.getBoundingClientRect()
          return buttons.filter((button) => {
            const box = button.getBoundingClientRect()
            return box.left < row.left - 1 || box.right > row.right + 1
          }).length
        })
        .toBe(0)
    }
  },
)

it.each([
  { locale: 'en', direction: 'ltr', messages: en },
  { locale: 'ar', direction: 'rtl', messages: ar },
])(
  'scrolls inside a narrow grid section instead of widening it ($locale)',
  async ({ locale, direction, messages }) => {
    await page.viewport(390, 844)
    const path = `/${locale}/articles/reading`
    render(
      <NextIntlClientProvider locale={locale} messages={messages} timeZone="Africa/Cairo">
        <section className="grid gap-3" dir={direction} style={{ width: 170 }}>
          <ArticleActionRow label={messages.Share.heading}>
            <ShareBar label={messages.Share.article} path={path} title="Reading" />
          </ArticleActionRow>
        </section>
      </NextIntlClientProvider>,
    )

    const viewport = screen.getByRole('region', { name: messages.Share.heading })
    await expect.poll(() => viewport.getBoundingClientRect().width).toBe(170)
  },
)

it.each([
  { locale: 'en', direction: 'ltr', messages: en, flush: true, theme: 'light' },
  { locale: 'ar', direction: 'rtl', messages: ar, flush: true, theme: 'dark' },
  { locale: 'en', direction: 'ltr', messages: en, flush: false, theme: 'dark' },
  { locale: 'ar', direction: 'rtl', messages: ar, flush: false, theme: 'light' },
])(
  'is one tab stop that scrolls by arrow keys with its ring inside ($locale, flush $flush, $theme)',
  async ({ locale, direction, messages, flush, theme }) => {
    await page.viewport(1440, 900)
    document.documentElement.dataset.theme = theme
    onTestFinished(() => document.documentElement.removeAttribute('data-theme'))
    render(
      <NextIntlClientProvider locale={locale} messages={messages} timeZone="Africa/Cairo">
        <div dir={direction} style={{ width: 170 }}>
          <ArticleActionRow flush={flush} label={messages.Share.heading}>
            <ShareBar label={messages.Share.article} path={`/${locale}/a`} title="Reading" />
          </ArticleActionRow>
        </div>
      </NextIntlClientProvider>,
    )
    const viewport = screen.getByRole('region', { name: messages.Share.heading })
    const buttons = within(viewport).getAllByRole('button')

    await userEvent.tab()
    await expect.poll(() => document.activeElement).toBe(buttons[0])
    await userEvent.keyboard('{End}')
    const last = buttons.at(-1)!
    await expect.poll(() => document.activeElement).toBe(last)
    await expect
      .poll(() => {
        const row = viewport.getBoundingClientRect()
        const box = last.getBoundingClientRect()
        return box.left >= row.left - 1 && box.right <= row.right + 1
      })
      .toBe(true)
    const ring = getComputedStyle(last)
    expect(ring.outlineStyle).toBe('solid')
    expect(parseFloat(ring.outlineOffset)).toBeLessThanOrEqual(-parseFloat(ring.outlineWidth))
  },
)
