import { cleanup, render, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'

import '@/components/arc/foundation.css'
import { Combobox } from '@/components/arc/combobox/combobox'
import { Input } from '@/components/arc/input/input'
import { SearchField } from '@/components/arc/search-field/search-field'
import { Select } from '@/components/arc/select/select'
import { Textarea } from '@/components/arc/textarea/textarea'
import toolbar from '@/portal/lists/toolbar.module.css'

const ARC = {
  light: {
    border: 'oklch(93.5% 0 0)',
    strong: 'oklch(82% 0 0)',
    foreground: 'oklch(15% 0 0)',
    accent: 'oklch(33% 0 0)',
    danger: 'oklch(53% 0.18 10)',
  },
  dark: {
    border: 'oklch(29% 0 0)',
    strong: 'oklch(40% 0 0)',
    foreground: 'oklch(96% 0 0)',
    accent: 'oklch(80% 0 0)',
    danger: 'oklch(71% 0.155 8)',
  },
}

const bytes = (colour: string) => {
  const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
  context.fillStyle = colour
  context.fillRect(0, 0, 1, 1)
  return [...context.getImageData(0, 0, 1, 1).data]
}

const expectBorder = (element: Element, colour: string) =>
  expect
    .poll(() => {
      const got = bytes(getComputedStyle(element).borderTopColor)
      return bytes(colour).every((byte, i) => Math.abs(byte - (got[i] ?? -9)) <= 1)
        ? colour
        : getComputedStyle(element).borderTopColor
    })
    .toBe(colour)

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

describe.each(['light', 'dark'] as const)('field borders are Arc’s in the %s theme', (theme) => {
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

  it('at rest: 1px, the control radius and Arc’s colour', async () => {
    show(<Fields />)
    await away()
    for (const element of [name(), bio(), country(), city()]) expectShape(element)
    await expectBorder(name(), arc.strong)
    await expectBorder(bio(), arc.strong)
    await expectBorder(country(), arc.border)
    await expectBorder(city(), arc.border)
  })

  it('under the pointer', async () => {
    show(<Fields />)
    for (const [element, colour] of [
      [name, arc.foreground],
      [bio, arc.foreground],
      [country, arc.strong],
      [city, arc.strong],
    ] as const) {
      await userEvent.hover(element())
      await expectBorder(element(), colour)
    }
  })

  it('on keyboard focus', async () => {
    show(<Fields />)
    screen.getByRole('button', { name: 'before' }).focus()
    for (const [target, framed, colour] of [
      [name, name, arc.foreground],
      [bio, bio, arc.foreground],
      [country, country, arc.strong],
    ] as const) {
      await userEvent.tab()
      expect(target()).toHaveFocus()
      await expectBorder(framed(), colour)
    }
    await userEvent.tab()
    expect(cityInput()).toHaveFocus()
    await expectBorder(city(), arc.strong)
    await userEvent.keyboard('{Escape}')
    expect(cityInput()).toHaveFocus()
    await expectBorder(city(), arc.accent)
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

  it('keeps the portal toolbar search quiet at rest and marks its focus', async () => {
    show(
      <div className={toolbar.toolbar}>
        <button type="button">before</button>
        <SearchField label="Search" value="" onValueChange={() => {}} />
      </div>,
    )
    const search = () => screen.getByRole('searchbox', { name: 'Search' })
    await away()
    await expectBorder(search().parentElement!, arc.border)
    await userEvent.click(search())
    await expectBorder(search().parentElement!, arc.foreground)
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

  it('when disabled', async () => {
    show(<Fields disabled />)
    for (const [element, colour] of [
      [name, arc.strong],
      [bio, arc.strong],
      [country, arc.border],
      [city, arc.border],
    ] as const) {
      await userEvent.hover(element(), { force: true })
      await expectBorder(element(), colour)
    }
  })

  it('when read-only: the resting border, as in Arc', async () => {
    show(
      <>
        <button type="button">before</button>
        <Input label="Name" readOnly />
        <Textarea label="Bio" readOnly />
      </>,
    )
    await away()
    await expectBorder(name(), arc.strong)
    await expectBorder(bio(), arc.strong)
  })
})
