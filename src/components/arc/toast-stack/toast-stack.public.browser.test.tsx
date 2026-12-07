import { act, cleanup, render, screen } from '@testing-library/react'
import { useEffect } from 'react'
import { afterEach, describe, expect, it } from 'vitest'

import '../foundation.css'
import '../../../app/(frontend)/skin.css'
import '../../../app/(frontend)/public-theme.css'
import { ToastStack, ToastStackProvider, useToastStack, type ToastStackApi } from './toast-stack'

afterEach(() => {
  cleanup()
  document.documentElement.removeAttribute('dir')
  document.documentElement.removeAttribute('data-theme')
})

function Probe({ into }: { into: { current: ToastStackApi | null } }) {
  const api = useToastStack()
  useEffect(() => {
    into.current = api
  })
  return null
}

const mount = (site: boolean) => {
  const api: { current: ToastStackApi | null } = { current: null }
  render(
    <ToastStackProvider>
      {site ? <div data-site-frame="" /> : <div data-portal-shell="" />}
      <Probe into={api} />
      <ToastStack
        position={document.documentElement.dir === 'rtl' ? 'bottom-left' : 'bottom-right'}
      />
    </ToastStackProvider>,
  )
  return api
}

const cardOf = (title: string) => {
  const card = screen.getByText(title).closest<HTMLElement>('[data-slot="card"]')
  if (!card) throw new Error(`no card for ${title}`)
  return card
}

describe('ToastStack on the public site', () => {
  it('is square, flat and on a hairline, like the Portal toast the skin draws', async () => {
    const api = mount(true)
    act(() => void api.current!.toast({ title: 'Saved', duration: Infinity }))
    const card = getComputedStyle(cardOf('Saved'))
    expect(card.borderTopLeftRadius).toBe('2px')
    expect(card.boxShadow).toBe('none')
    expect(card.borderTopWidth).toBe('1px')
    expect(card.borderTopColor).toBe('rgb(218, 217, 214)')
    cleanup()

    const portal = mount(false)
    act(() => void portal.current!.toast({ title: 'Sent', duration: Infinity }))
    const skin = getComputedStyle(cardOf('Sent'))
    expect(skin.borderTopLeftRadius).toBe('2px')
    expect(skin.boxShadow).toBe('none')
  })

  it('in dark mode the front toast stands ahead of the tucked ones', async () => {
    document.documentElement.setAttribute('data-theme', 'dark')
    const api = mount(true)
    act(() => void api.current!.toast({ title: 'First', duration: Infinity }))
    act(() => void api.current!.toast({ title: 'Second', duration: Infinity }))
    await expect
      .poll(() => getComputedStyle(cardOf('Second')).backgroundColor)
      .toBe('rgb(17, 17, 16)')
    await expect
      .poll(() => getComputedStyle(cardOf('First')).backgroundColor)
      .toBe('rgb(10, 10, 9)')
  })

  it('marks a status with a rail on the start edge, never the title', async () => {
    document.documentElement.setAttribute('dir', 'rtl')
    const api = mount(true)
    act(() => void api.current!.toast({ type: 'error', title: 'Failed', duration: Infinity }))
    const card = cardOf('Failed')
    const style = getComputedStyle(card)
    expect(style.borderRightWidth).toBe('2px')
    expect(style.borderRightColor).toBe('rgb(193, 38, 3)')
    expect(style.borderLeftWidth).toBe('1px')
    expect(getComputedStyle(screen.getByText('Failed')).color).toBe('rgb(33, 32, 28)')
  })

  it.each(['ltr', 'rtl'] as const)('pads the start edge more than the end (%s)', (dir) => {
    document.documentElement.setAttribute('dir', dir)
    const api = mount(false)
    act(() => void api.current!.toast({ title: 'Saved', duration: Infinity }))
    const content = getComputedStyle(cardOf('Saved').firstElementChild!)
    const [start, end] =
      dir === 'rtl'
        ? [content.paddingRight, content.paddingLeft]
        : [content.paddingLeft, content.paddingRight]
    expect([start, end]).toEqual(['16px', '12px'])
  })
})
