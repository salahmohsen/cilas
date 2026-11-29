import { afterEach, describe, expect, it } from 'vitest'

import { isFoldKey, type FoldKeyEvent } from './fold-key'
import type { Platform } from '@/components/arc/kbd/kbd'

const ON = { overlayOpen: () => false, wide: true, platform: 'other' as Platform }

const mount = (html: string) => {
  const host = document.createElement('div')
  host.innerHTML = html
  document.body.append(host)
  return host.querySelector('[data-target]') ?? host.firstElementChild!
}

const press = (
  target: EventTarget,
  overrides: Partial<FoldKeyEvent> = {},
  context: Partial<typeof ON> = {},
) => {
  const mac = (context.platform ?? ON.platform) === 'mac'
  return isFoldKey(
    {
      code: 'Backslash',
      shiftKey: false,
      altKey: false,
      ctrlKey: !mac,
      metaKey: mac,
      repeat: false,
      isComposing: false,
      defaultPrevented: false,
      target,
      ...overrides,
    },
    { ...ON, ...context },
  )
}

afterEach(() => {
  document.body.replaceChildren()
})

describe.each(['mac', 'other'] as const)('isFoldKey on %s', (platform) => {
  it.each([
    ['a main', '<main tabindex="-1"></main>'],
    ['a link', '<a href="/x">x</a>'],
    ['a button', '<button>x</button>'],
    ['a checkbox', '<input type="checkbox" />'],
    ['a radio', '<input type="radio" />'],
  ])('Mod+\\ folds from %s', (_name, html) => {
    expect(press(mount(html), {}, { platform })).toBe(true)
  })

  it('Mod+\\ folds from the document', () => {
    expect(press(document, {}, { platform })).toBe(true)
  })

  it.each([
    ['no modifier', { ctrlKey: false, metaKey: false }],
    ['both Ctrl and Command', { ctrlKey: true, metaKey: true }],
    ['Shift too', { shiftKey: true }],
    ['Alt too, as AltGr sends it', { altKey: true }],
    ['another key', { code: 'BracketLeft' }],
    ['a held key', { repeat: true }],
    ['an IME composition', { isComposing: true }],
    ['a key a widget took', { defaultPrevented: true }],
  ])('the key does nothing with %s', (_name, overrides) => {
    expect(press(mount('<main></main>'), overrides, { platform })).toBe(false)
  })

  it('the other platform’s modifier does nothing', () => {
    const mac = platform === 'mac'
    expect(press(mount('<main></main>'), { ctrlKey: mac, metaKey: !mac }, { platform })).toBe(false)
  })
})

describe('isFoldKey', () => {
  it.each([
    ['the layout is the phone layout', { wide: false }],
    ['a dialog or menu is open', { overlayOpen: () => true }],
  ])('the key does nothing when %s', (_name, context) => {
    expect(press(mount('<main></main>'), {}, context)).toBe(false)
  })

  it.each([
    ['a text input', '<input type="text" />'],
    ['a search input', '<input type="search" />'],
    ['an email input', '<input type="email" />'],
    ['an input with no type', '<input />'],
    ['a textarea', '<textarea></textarea>'],
    ['a select', '<select><option>a</option></select>'],
    ['a contenteditable', '<div contenteditable="true"></div>'],
    ['a child of a contenteditable', '<div contenteditable><span data-target>x</span></div>'],
    [
      'a contenteditable="false" inside a contenteditable',
      '<div contenteditable><span contenteditable="false" data-target>x</span></div>',
    ],
    ['a textbox', '<div role="textbox" tabindex="0"></div>'],
    ['a combobox', '<div role="combobox" tabindex="0"></div>'],
    ['a child of a menu', '<div role="menu"><button data-target>x</button></div>'],
    ['a child of a dialog role', '<div role="dialog"><button data-target>x</button></div>'],
    ['a child of a dialog element', '<dialog open><button data-target>x</button></dialog>'],
    [
      'a listbox option',
      '<div role="listbox"><div role="option" tabindex="0" data-target>x</div></div>',
    ],
    [
      'a grid cell',
      '<div role="grid"><div role="row"><div role="gridcell" tabindex="0" data-target>x</div></div></div>',
    ],
    ['a tree item', '<ul role="tree"><li role="treeitem" tabindex="0" data-target>x</li></ul>'],
    ['a slider', '<div role="slider" tabindex="0"></div>'],
    ['a tab', '<div role="tablist"><button role="tab" data-target>x</button></div>'],
    [
      'a table row that takes focus',
      '<table><tbody><tr tabindex="0" data-target><td>x</td></tr></tbody></table>',
    ],
  ])('the key does nothing from %s', (_name, html) => {
    expect(press(mount(html))).toBe(false)
  })

  it.each([
    ['another key', { code: 'KeyB' }],
    ['a modifier', { code: 'ShiftLeft', shiftKey: true }],
    ['the key with no modifier', { ctrlKey: false }],
  ])('the page is not searched for an open dialog on %s', (_name, overrides) => {
    let looked = 0
    press(mount('<main></main>'), overrides, {
      overlayOpen: () => {
        looked++
        return false
      },
    })
    expect(looked).toBe(0)
  })

  it('the page is searched for an open dialog on the fold key', () => {
    let looked = 0
    press(
      mount('<main></main>'),
      {},
      {
        overlayOpen: () => {
          looked++
          return false
        },
      },
    )
    expect(looked).toBe(1)
  })

  it('a lone contenteditable="false" is not a typing target', () => {
    expect(press(mount('<div contenteditable="false" tabindex="0"></div>'))).toBe(true)
  })
})
