import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'

import '@/components/arc/foundation.css'
import { BottomSheet } from '@/components/arc/bottom-sheet/bottom-sheet'
import { Dialog, DialogContent } from '@/components/arc/dialog/dialog'
import { Drawer, DrawerContent } from '@/components/arc/drawer/drawer'
import { ScrollArea } from '@/components/arc/scroll-area/scroll-area'

const WORDS = {
  en: { dir: 'ltr', title: 'Reading', text: 'A long line of notes to read.', action: 'Save' },
  ar: { dir: 'rtl', title: 'قراءة', text: 'سطر طويل من الملاحظات للقراءة.', action: 'حفظ' },
} as const

type Locale = keyof typeof WORDS

const lines = (locale: Locale) =>
  Array.from({ length: 80 }, (_, i) => <p key={i}>{WORDS[locale].text}</p>)

const surfaces = {
  drawer: (locale: Locale, children: ReactNode) => (
    <Drawer open onOpenChange={() => {}}>
      <DrawerContent title={WORDS[locale].title} aria-describedby={undefined}>
        {children}
      </DrawerContent>
    </Drawer>
  ),
  'bottom sheet': (locale: Locale, children: ReactNode) => (
    <BottomSheet title={WORDS[locale].title} detents={[0.9]} open onOpenChange={() => {}}>
      {children}
    </BottomSheet>
  ),
  'dialog without chrome': (locale: Locale, children: ReactNode) => (
    <Dialog open onOpenChange={() => {}}>
      <DialogContent title={WORDS[locale].title} chrome={false} aria-describedby={undefined}>
        {children}
      </DialogContent>
    </Dialog>
  ),
}

const speak = (locale: Locale) => {
  document.documentElement.lang = locale
  document.documentElement.dir = WORDS[locale].dir
}

const pressAndSettle = async (region: Element, key: string) => {
  const settled = new Promise((resolve) =>
    region.addEventListener('scrollend', resolve, { once: true }),
  )
  await userEvent.keyboard(key)
  await settled
}

const tabTo = async (target: () => Element | null) => {
  for (let press = 0; press < 4; press++) {
    await userEvent.tab()
    if (document.activeElement === target()) return
  }
}

afterEach(() => {
  document.documentElement.removeAttribute('lang')
  document.documentElement.removeAttribute('dir')
})

describe.each(Object.entries(surfaces))('keyboard scroll in a %s', (_, surface) => {
  it.each(['en', 'ar'] as const)('scrolls a body of text only (%s)', async (locale) => {
    speak(locale)
    render(surface(locale, lines(locale)))
    const region = await screen.findByRole('region', { name: WORDS[locale].title })

    await tabTo(() => region)
    expect(region).toHaveFocus()
    expect(getComputedStyle(region).outlineStyle).not.toBe('none')
    expect(getComputedStyle(region).outlineOffset).toBe('-2px')

    await pressAndSettle(region, '{ArrowDown}')
    const afterArrow = region.scrollTop
    expect(afterArrow).toBeGreaterThan(0)
    await pressAndSettle(region, '{PageDown}')
    expect(region.scrollTop).toBeGreaterThan(afterArrow + 100)
    await pressAndSettle(region, '{End}')
    expect(region.scrollHeight - region.clientHeight - region.scrollTop).toBeLessThanOrEqual(1)
    await pressAndSettle(region, '{Home}')
    expect(region.scrollTop).toBe(0)
  })

  it.each(['en', 'ar'] as const)('adds no tab stop beside a control (%s)', async (locale) => {
    speak(locale)
    render(
      surface(
        locale,
        <>
          <button type="button">{WORDS[locale].action}</button>
          {lines(locale)}
        </>,
      ),
    )
    const action = await screen.findByRole('button', { name: WORDS[locale].action })

    await tabTo(() => action)
    expect(action).toHaveFocus()
    expect(action.parentElement).toHaveAttribute('tabindex', '-1')
    expect(screen.queryByRole('region', { name: WORDS[locale].title })).toBeNull()
  })

  it('adds and removes the tab stop as the body changes', async () => {
    const body = (control: boolean, long: boolean) =>
      surface(
        'en',
        <>
          <button type="button" disabled={!control}>
            {WORDS.en.action}
          </button>
          {long ? lines('en') : <p>{WORDS.en.text}</p>}
        </>,
      )
    const stop = () => screen.queryByRole('region', { name: WORDS.en.title })
    const view = render(body(false, false))
    await screen.findByRole('button', { name: WORDS.en.action })
    expect(stop()).toBeNull()

    view.rerender(body(false, true))
    await expect.poll(stop).not.toBeNull()

    view.rerender(body(true, true))
    await expect.poll(stop).toBeNull()
  })
})

describe('the tab stop of a scroll area', () => {
  it('follows a change of viewportTabIndex and keeps its own label', async () => {
    const area = (viewportTabIndex: 0 | -1, label?: string) => (
      <ScrollArea
        maxHeight={120}
        viewportTabIndex={viewportTabIndex}
        scrollLabel={WORDS.en.title}
        label={label}
      >
        {lines('en')}
      </ScrollArea>
    )
    const view = render(area(-1))
    const viewport = (await screen.findByRole('region', { name: WORDS.en.title })) as HTMLElement
    expect(viewport.tabIndex).toBe(0)

    view.rerender(area(0))
    expect(screen.queryByRole('region')).toBeNull()
    expect(viewport.tabIndex).toBe(0)

    view.rerender(area(0, WORDS.en.action))
    expect(screen.getByRole('region', { name: WORDS.en.action })).toBe(viewport)

    view.rerender(area(-1, WORDS.en.action))
    expect(screen.getByRole('region', { name: WORDS.en.title })).toBe(viewport)

    view.rerender(area(0, WORDS.en.action))
    expect(screen.getByRole('region', { name: WORDS.en.action })).toBe(viewport)
  })
})
