import { cleanup, render, screen } from '@testing-library/react'
import { createRef, useState } from 'react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'

import '@/components/arc/foundation.css'
import { TriageList, type TriageListHandle } from '@/components/sdk/triage-list'

import { emulateMedia } from '../../../testing/media.test-utils'

declare global {
  var __UI_SDK_STRICT__: boolean | undefined
}

const GROUPS = [
  { id: 'open', heading: 'Open', values: ['Alpha', 'Bravo'] },
  { id: 'closed', heading: 'Closed', values: ['Charlie'] },
]

function Host({
  onSelect,
  onOpen,
  handle,
}: {
  onSelect?: (value: string) => void
  onOpen?: (value: string) => void
  handle?: React.Ref<TriageListHandle>
}) {
  const [value, setValue] = useState<string | null>('Alpha')
  return (
    <>
      <button type="button">before</button>
      <TriageList
        ref={handle}
        label="Items"
        value={value}
        onSelect={(next) => {
          setValue(next)
          onSelect?.(next)
        }}
        onOpen={(next) => {
          setValue(next)
          onOpen?.(next)
        }}
        groups={GROUPS.map((group) => ({
          id: group.id,
          heading: group.heading,
          items: group.values.map((entry) => ({ value: entry, textValue: entry, content: entry })),
        }))}
      />
      <button type="button">after</button>
    </>
  )
}

const option = (name: string) => screen.getByRole('option', { name })
const selected = () =>
  screen
    .getAllByRole('option')
    .filter((entry) => entry.getAttribute('aria-selected') === 'true')
    .map((entry) => entry.textContent)

describe('TriageList', () => {
  beforeAll(() => {
    globalThis.__UI_SDK_STRICT__ = true
  })
  afterEach(cleanup)

  it('names the list and each of its groups', async () => {
    render(<Host />)
    expect(screen.getByRole('listbox', { name: 'Items' })).toBeInTheDocument()
    expect(await screen.findByRole('group', { name: 'Open' })).toBeInTheDocument()
    expect(await screen.findByRole('group', { name: 'Closed' })).toBeInTheDocument()
    expect(selected()).toEqual(['Alpha'])
  })

  it('one Tab enters on the selected option, marked, and the next Tab leaves', async () => {
    render(<Host />)
    const edge = () => getComputedStyle(option('Alpha')).borderTopColor
    const atRest = edge()
    screen.getByRole('button', { name: 'before' }).focus()
    await userEvent.keyboard('{Tab}')
    expect(option('Alpha')).toHaveFocus()
    await expect.poll(edge).not.toBe(atRest)
    await userEvent.keyboard('{Tab}')
    expect(screen.getByRole('button', { name: 'after' })).toHaveFocus()
  })

  it('fills the selected option and gives it no edge, except in forced colours', async () => {
    render(<Host />)
    const style = (name: string) => getComputedStyle(option(name))
    const clear = 'rgba(0, 0, 0, 0)'
    expect(style('Alpha').borderTopColor).toBe(clear)
    expect(style('Alpha').backgroundColor).not.toBe(style('Bravo').backgroundColor)
    await emulateMedia({ 'forced-colors': 'active' })
    expect(style('Alpha').borderTopWidth).not.toBe(style('Bravo').borderTopWidth)
  })

  it('marks the selected option with a 3px ink bar, 4px under more contrast', async () => {
    render(<Host />)
    const bar = (name: string) => getComputedStyle(option(name), '::before').inlineSize
    expect(bar('Alpha')).toBe('3px')
    expect(bar('Bravo')).not.toBe('3px')
    await emulateMedia({ 'prefers-contrast': 'more' })
    expect(bar('Alpha')).toBe('4px')
  })

  it('arrow keys move the selection across groups and open nothing', async () => {
    const onSelect = vi.fn()
    const onOpen = vi.fn()
    render(<Host onSelect={onSelect} onOpen={onOpen} />)
    option('Alpha').focus()
    await userEvent.keyboard('{ArrowDown}{ArrowDown}')
    expect(option('Charlie')).toHaveFocus()
    expect(selected()).toEqual(['Charlie'])
    expect(onSelect.mock.calls).toEqual([['Bravo'], ['Charlie']])
    expect(onOpen).not.toHaveBeenCalled()
  })

  it('Enter, Space and a press open the item, also the selected one', async () => {
    const onOpen = vi.fn()
    render(<Host onOpen={onOpen} />)
    option('Alpha').focus()
    await userEvent.keyboard('{Enter}')
    expect(onOpen).toHaveBeenLastCalledWith('Alpha')
    await userEvent.keyboard(' ')
    expect(onOpen).toHaveBeenLastCalledWith('Alpha')
    await userEvent.click(option('Bravo'))
    expect(onOpen).toHaveBeenLastCalledWith('Bravo')
    expect(selected()).toEqual(['Bravo'])
  })

  it('its handle moves focus to the named option, else to the Tab stop', async () => {
    const handle = createRef<TriageListHandle>()
    render(<Host handle={handle} />)
    handle.current?.focus('Charlie')
    expect(option('Charlie')).toHaveFocus()
    screen.getByRole('button', { name: 'before' }).focus()
    handle.current?.focus('gone')
    expect(screen.getByRole('listbox')).toContainElement(document.activeElement as HTMLElement)
  })

  it('moves by the arrow keys in right to left', async () => {
    render(
      <div dir="rtl">
        <Host />
      </div>,
    )
    option('Alpha').focus()
    await userEvent.keyboard('{ArrowDown}')
    expect(option('Bravo')).toHaveFocus()
    const text = getComputedStyle(option('Bravo')).textAlign
    expect(text).toBe('start')
  })

  it('has no transition with reduced motion', async () => {
    await emulateMedia({ 'prefers-reduced-motion': 'no-preference' })
    render(<Host />)
    const duration = () => getComputedStyle(option('Alpha')).transitionDuration
    expect(duration()).not.toBe('0s')
    await emulateMedia({ 'prefers-reduced-motion': 'reduce' })
    expect(duration()).toBe('0s')
  })
})
