import { cleanup, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'

import './arc/foundation.css'
import { CommandPalette } from '@/components/arc/command-palette/command-palette'
import { FloatingButtonGroup } from '@/components/arc/floating-button-group/floating-button-group'
import { RichTextEditor } from '@/components/arc/rich-text-editor/rich-text-editor'
import { UserMenu } from '@/components/arc/user-menu/user-menu'
import { SearchResults } from '@/components/search-results'
import { SiteSearch } from '@/components/site-search'
import { ComposerField } from '@/components/space/composer-field'

import { renderWithIntl } from '../../testing/intl.test-utils'
import { emulatePlatform, resetPlatform } from '../../testing/platform.test-utils'

const expectCaps = (root: Element, keys: string[]) => {
  const caps = [...root.querySelectorAll('kbd')]
  expect(caps.map((cap) => cap.textContent)).toEqual(keys)
  for (const cap of caps) expect(getComputedStyle(cap).direction).toBe('ltr')
  const boxes = caps.map((cap) => cap.getBoundingClientRect())
  for (let index = 1; index < boxes.length; index++)
    expect(boxes[index - 1]!.right).toBeLessThanOrEqual(boxes[index]!.left + 0.5)
}

const tooltipCaps = async () => {
  const tooltip = await screen.findByRole('tooltip')
  return [...tooltip.querySelectorAll('kbd')]
}

beforeEach(async () => {
  await emulatePlatform('Linux')
})

afterEach(async () => {
  cleanup()
  document.documentElement.removeAttribute('dir')
  await resetPlatform()
})

describe.each([
  { locale: 'en', dir: 'ltr' },
  { locale: 'ar', dir: 'rtl' },
] as const)('rendered shortcuts ($locale)', ({ locale, dir }) => {
  const mount = (ui: React.ReactNode) => {
    document.documentElement.dir = dir
    return renderWithIntl(ui, { locale })
  }

  it.each([
    ['macOS', ['⌘', 'K']],
    ['Linux', ['Ctrl', 'K']],
  ] as const)('the site search button shows the keys of %s', async (platform, keys) => {
    await emulatePlatform(platform)
    const { container } = mount(<SiteSearch />)
    expectCaps(container.querySelector('.site-search-keys')!, [...keys])
  })

  it('the search panel shows its slash and Escape keys', () => {
    const { container } = mount(
      <SearchResults
        query=""
        onQueryChange={() => {}}
        onClose={() => {}}
        facets={[]}
        hiddenFacets={new Set()}
        onToggleFacet={() => {}}
        onClearFilters={() => {}}
        rows={[]}
        sectionOf={() => ({ label: '', icon: null })}
        total={0}
        hasMore={false}
        onShowMore={() => {}}
        seconds={null}
        searching={false}
        failed={false}
        sort="relevance"
        onSortChange={() => {}}
        onOpen={() => {}}
      />,
    )
    const caps = [...container.querySelectorAll('kbd')].map((cap) => cap.textContent)
    expect(caps).toEqual(expect.arrayContaining(['/', 'Esc']))
  })

  it('the command palette shows its own keys and an item’s keys', () => {
    mount(
      <CommandPalette
        onClose={() => {}}
        items={[{ id: 'new', label: 'New note', shortcut: 'mod+shift+n' }]}
      />,
    )
    expectCaps(screen.getByRole('button', { name: 'Close command palette' }), ['Esc'])
    expectCaps(screen.getByRole('img', { name: 'Control K' }), ['Ctrl', 'K'])
    expectCaps(screen.getByRole('option', { name: /New note/ }), ['Ctrl', 'Shift', 'N'])
  })

  it('a floating button group tooltip shows the keys', async () => {
    mount(
      <FloatingButtonGroup
        label="Board"
        items={[{ id: 'undo', label: 'Undo', shortcut: 'mod+z' }]}
      />,
    )
    await userEvent.tab()
    await tooltipCaps()
    expectCaps(screen.getByRole('tooltip'), ['Ctrl', 'Z'])
  })

  it('a user menu row shows its keys', async () => {
    mount(
      <UserMenu
        user={{ name: 'Nour', email: 'nour@cilas.test' }}
        items={[{ label: 'Settings', keys: ['⌘', ','], onSelect: () => {} }]}
      />,
    )
    await userEvent.click(screen.getAllByRole('button')[0]!)
    expectCaps(await screen.findByRole('menuitem', { name: 'Settings' }), ['⌘', ','])
  })

  it('an editor toolbar button shows its keys in a tooltip, not in a title', async () => {
    mount(<RichTextEditor aria-label="Body" defaultMarkdown="Some words here" />)
    await userEvent.click(screen.getByText('Some words here'))
    await userEvent.keyboard('{Control>}a{/Control}')
    await waitFor(
      () =>
        expect(
          parseFloat(document.querySelector<HTMLElement>('[role="toolbar"]')!.style.width),
        ).toBeGreaterThan(1),
      { timeout: 5000 },
    )
    // WARNING: the editor can size its toolbar and keep it hidden until it renders again, as here after one more key.
    await userEvent.keyboard('{Shift>}{ArrowLeft}{/Shift}')
    const bold = await screen.findByRole('button', { name: 'Bold' }, { timeout: 5000 })
    expect(bold).not.toHaveAttribute('title')
    await userEvent.hover(bold)
    expect((await tooltipCaps()).map((cap) => cap.textContent)).toEqual(['Ctrl', 'B'])
  })

  it('the slash menu shows one cap for each character a block shortcut types', async () => {
    mount(<RichTextEditor aria-label="Body" />)
    await userEvent.click(screen.getByRole('textbox', { name: 'Body' }))
    await userEvent.keyboard('/')
    expectCaps(await screen.findByRole('option', { name: /^Heading 2/ }), ['#', '#'])
    expectCaps(screen.getByRole('option', { name: /^Quote/ }), ['>'])
  })

  it.each([
    ['without sessions', [], ['@']],
    ['with sessions', [{ label: 'Session 1', mention: '#s1', href: '/s/1' }], ['@', '#']],
  ] as const)('the composer hint shows its keys %s', (_name, sessions, keys) => {
    const { container } = mount(
      <ComposerField label="Post" mentions={[]} sessions={[...sessions] as never} />,
    )
    expect([...container.querySelectorAll('kbd')].map((cap) => cap.textContent)).toEqual([...keys])
    expect(screen.getByRole('textbox', { name: 'Post' })).toHaveAccessibleDescription(
      locale === 'en' ? /^Type @ to mention someone\./ : /^اكتب @ لتذكر أحدًا\./u,
    )
  })
})
