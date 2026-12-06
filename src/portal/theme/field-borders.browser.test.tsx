import { cleanup, render, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'

import '@/components/arc/foundation.css'
import { Combobox } from '@/components/arc/combobox/combobox'
import { Input } from '@/components/arc/input/input'
import { MentionInput } from '@/components/arc/mention-input/mention-input'
import { SearchField } from '@/components/arc/search-field/search-field'
import { Select } from '@/components/arc/select/select'
import { Textarea } from '@/components/arc/textarea/textarea'
import toolbar from '@/portal/lists/toolbar.module.css'

const ARC = {
  light: {
    surface: 'oklch(100% 0 0)',
    rest: 'oklch(82% 0 0)',
    quietRest: 'oklch(93.5% 0 0)',
    foreground: 'oklch(15% 0 0)',
    accent: 'oklch(33% 0 0)',
    danger: 'oklch(53% 0.18 10)',
    strong: 'oklch(62% 0 0)',
  },
  dark: {
    surface: 'oklch(21.5% 0 0)',
    rest: 'oklch(40% 0 0)',
    quietRest: 'oklch(29% 0 0)',
    foreground: 'oklch(96% 0 0)',
    accent: 'oklch(80% 0 0)',
    danger: 'oklch(71% 0.155 8)',
    strong: 'oklch(56% 0 0)',
  },
}

const bytes = (colour: string) => {
  const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
  context.fillStyle = colour
  context.fillRect(0, 0, 1, 1)
  return [...context.getImageData(0, 0, 1, 1).data]
}

const luminance = (colour: string) => {
  const [r = 0, g = 0, b = 0] = bytes(colour).map((byte) => {
    const channel = byte / 255
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

const contrast = (a: string, b: string) => {
  const [hi = 0, lo = 0] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

const sameColour = (a: string, b: string) => {
  const [x, y] = [bytes(a), bytes(b)]
  return x.every((byte, i) => Math.abs(byte - (y[i] ?? -9)) <= 1)
}

const expectBorder = (element: Element, colour: string) =>
  expect
    .poll(() => {
      const got = getComputedStyle(element).borderTopColor
      return sameColour(got, colour) ? colour : got
    })
    .toBe(colour)

const expectStrongBorder = async (element: Element, colour: string, surface: string) => {
  await expectBorder(element, colour)
  expect(contrast(getComputedStyle(element).borderTopColor, surface)).toBeGreaterThanOrEqual(3)
}

const expectShape = (element: Element) => {
  const style = getComputedStyle(element)
  expect(style.borderTopWidth).toBe('1px')
  expect(style.borderTopStyle).toBe('solid')
  expect(style.borderTopLeftRadius).toBe('8px')
}

const OPTIONS = [{ value: 'a', label: 'Alpha' }]

function Fields({ disabled }: { disabled?: boolean }) {
  return (
    <div style={{ display: 'grid', gap: 24, width: 320 }}>
      <button type="button">before</button>
      <Input label="Name" disabled={disabled} />
      <Textarea label="Bio" disabled={disabled} />
      <Select label="Country" options={OPTIONS} disabled={disabled} />
      <Combobox label="City" options={OPTIONS} disabled={disabled} />
    </div>
  )
}

const name = () => screen.getByRole('textbox', { name: 'Name' })
const bio = () => screen.getByRole('textbox', { name: 'Bio' })
const country = () => screen.getByRole('combobox', { name: 'Country' })
const cityInput = () => screen.getByRole('combobox', { name: 'City' })
const city = () => cityInput().parentElement!
const away = () => userEvent.hover(screen.getByRole('button', { name: 'before' }))

describe.each(['light', 'dark'] as const)('field borders in the %s theme', (theme) => {
  const arc = ARC[theme]

  const show = (ui: ReactElement) => {
    document.documentElement.dataset.theme = theme
    return render(ui)
  }

  afterEach(async () => {
    await userEvent.unhover(document.body)
    cleanup()
    delete document.documentElement.dataset.theme
  })

  it('text fields rest on Arc’s border, pickers on the quiet border: 1px, 8px', async () => {
    show(<Fields />)
    await away()
    for (const element of [name(), bio(), country(), city()]) expectShape(element)
    await expectBorder(name(), arc.rest)
    await expectBorder(bio(), arc.rest)
    await expectBorder(country(), arc.quietRest)
    await expectBorder(city(), arc.quietRest)
  })

  it('under the pointer, the border darkens to a strong one', async () => {
    show(<Fields />)
    for (const [element, colour] of [
      [name, arc.foreground],
      [bio, arc.foreground],
      [country, arc.strong],
      [city, arc.strong],
    ] as const) {
      await userEvent.hover(element())
      await expectStrongBorder(element(), colour, arc.surface)
    }
  })

  it('a focused field keeps a strong border, an open combobox too', async () => {
    show(<Fields />)
    screen.getByRole('button', { name: 'before' }).focus()
    for (const [target, framed, colour] of [
      [name, name, arc.foreground],
      [bio, bio, arc.foreground],
      [country, country, arc.strong],
    ] as const) {
      await userEvent.tab()
      expect(target()).toHaveFocus()
      await expectStrongBorder(framed(), colour, arc.surface)
    }
    await userEvent.tab()
    expect(cityInput()).toHaveFocus()
    expect(cityInput()).toHaveAttribute('aria-expanded', 'true')
    await expectStrongBorder(city(), arc.strong, arc.surface)
    await userEvent.keyboard('{Escape}')
    expect(cityInput()).toHaveFocus()
    await expectStrongBorder(city(), arc.accent, arc.surface)
  })

  it('a focused mention field keeps a strong border', async () => {
    show(<MentionInput aria-label="Reply" />)
    await userEvent.click(screen.getByRole('combobox', { name: 'Reply' }))
    await expectStrongBorder(document.querySelector('[data-focused]')!, arc.strong, arc.surface)
  })

  it('the portal toolbar search is quiet at rest and strong on focus', async () => {
    show(
      <div className={toolbar.toolbar}>
        <button type="button">before</button>
        <SearchField label="Search" value="" onValueChange={() => {}} />
      </div>,
    )
    const search = () => screen.getByRole('searchbox', { name: 'Search' })
    await away()
    await expectBorder(search().parentElement!, arc.quietRest)
    await userEvent.click(search())
    await expectStrongBorder(search().parentElement!, arc.strong, arc.surface)
  })

  it('draws no ring on a text field a pointer focused', async () => {
    show(<Fields />)
    for (const field of [name, bio, cityInput]) {
      await userEvent.click(field())
      expect(field()).toHaveFocus()
      expect(getComputedStyle(field()).outlineStyle).toBe('none')
      await userEvent.keyboard('{Escape}')
    }
  })

  it('when invalid, also under the pointer', async () => {
    show(
      <>
        <Input label="Name" error="Required" />
        <Textarea label="Bio" error="Required" />
      </>,
    )
    for (const field of [name, bio]) {
      await expectBorder(field(), arc.danger)
      await userEvent.hover(field())
      await expectBorder(field(), arc.danger)
    }
  })

  it('when disabled, the same rest border', async () => {
    show(<Fields disabled />)
    for (const [element, colour] of [
      [name, arc.rest],
      [bio, arc.rest],
      [country, arc.quietRest],
      [city, arc.quietRest],
    ] as const) {
      await userEvent.hover(element(), { force: true })
      await expectBorder(element(), colour)
    }
  })

  it('when read-only, the rest border, as in Arc', async () => {
    show(
      <>
        <button type="button">before</button>
        <Input label="Name" readOnly />
        <Textarea label="Bio" readOnly />
      </>,
    )
    await away()
    await expectBorder(name(), arc.rest)
    await expectBorder(bio(), arc.rest)
  })
})
