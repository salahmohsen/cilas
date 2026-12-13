import { cleanup, screen, waitFor, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'

import '@/components/arc/foundation.css'
import '@/app/(frontend)/skin.css'

import type { PersonCard } from '@/lib/space-members'

import { IntlProvider, messagesOf } from '../../../testing/intl.test-utils'
import { emulateMedia } from '../../../testing/media.test-utils'
import { renderWithNavigation } from '../../../testing/navigation.test-utils'
import { MembersPanel } from './members-panel'
import { SpaceHeader } from './space-header'
import { SpaceMenu } from './space-menu'
import styles from './space.module.css'

const PICTURE = 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw=='

const members: PersonCard[] = ['Nour', 'Sami', 'Hala', 'Omar', 'Laila'].map((name, index) => ({
  id: index + 1,
  name,
  photo: null,
  role: 'Member',
  bio: null,
  links: [],
  href: null,
}))

const settings = {
  space: 1,
  posting: 'open',
  events: 'members',
  archived: false,
  about: '',
  aboutDefault: '',
  rules: '',
  rulesDefault: '',
  save: async () => ({ status: 'ok' as const }),
}

const LANGUAGES = [
  { locale: 'en', dir: 'ltr' },
  { locale: 'ar', dir: 'rtl' },
] as const

beforeEach(async () => {
  await page.viewport(1280, 800)
})

afterEach(async () => {
  cleanup()
  document.documentElement.removeAttribute('dir')
})

describe.each(LANGUAGES)('the space header ($locale)', ({ locale, dir }) => {
  const words = messagesOf[locale].Spaces
  const partnerNames = (['claude', 'gemini', 'grok', 'chatgpt', 'zai'] as const).map(
    (id) => messagesOf[locale].Share.providers[id],
  )

  type Props = {
    archived?: boolean
    title?: string
    cover?: string | null
  } & Partial<ComponentProps<typeof SpaceMenu>>

  const header = ({ archived = false, title = 'Studio', cover = PICTURE, ...menu }: Props) => {
    document.documentElement.dir = dir
    return (
      <IntlProvider locale={locale}>
        <div data-space-page>
          <SpaceHeader
            title={title}
            kind="community"
            cover={cover}
            archived={archived}
            members={<MembersPanel members={members} viewerId={null} />}
            menu={
              <SpaceMenu
                coursePage={null}
                studyPath={null}
                rail={<p>Rail words</p>}
                participation={null}
                now="2026-10-27T12:00:00Z"
                settings={null}
                {...menu}
              />
            }
          />
        </div>
      </IntlProvider>
    )
  }
  const mount = (props: Props = {}) => renderWithNavigation(header(props))

  const menuButton = () => screen.getByRole('button', { name: words.menu })
  const items = () => screen.getAllByRole('menuitem').map((item) => item.textContent)
  const openMenu = async () => {
    await userEvent.click(menuButton())
    await screen.findByRole('menu')
  }
  const closeMenu = async () => {
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
    await waitFor(() => expect(menuButton()).toHaveFocus())
  }
  const coverOf = (container: HTMLElement) =>
    container.querySelector<HTMLElement>(`.${styles.headCover}`)!
  const overlaps = (a: DOMRect, b: DOMRect) =>
    a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom

  it.each([false, true])('says in words whether the space is open (archived: %s)', (archived) => {
    mount({ archived })
    const header = screen.getByRole('banner')
    expect(within(header).getByText(archived ? words.archived : words.open)).toBeVisible()
    expect(header).not.toHaveTextContent(archived ? words.open : words.archived)
  })

  it('puts three faces and the rest on one button that opens the members, and takes focus back', async () => {
    mount()
    const faces = screen.getByRole('button', { name: /5|٥/ })
    expect(faces.children).toHaveLength(4)
    expect(getComputedStyle(faces.lastElementChild!, '::after').content).toMatch(/^"\+(2|٢)"$/)
    expect(faces).toHaveTextContent(/^$/)
    await userEvent.click(faces)
    const panel = await screen.findByRole('dialog', { name: words.members })
    expect(panel).toHaveTextContent('Laila')
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(faces).toHaveFocus())
  })

  it('shows the member count in a tooltip that adds no second announcement', async () => {
    mount()
    const faces = screen.getByRole('button', { name: /5|٥/ })
    faces.focus()
    expect(await screen.findByRole('tooltip', { hidden: true })).toHaveTextContent(
      faces.getAttribute('aria-label')!,
    )
    expect(faces).not.toHaveAttribute('aria-describedby')
    expect(screen.queryByRole('tooltip')).toBeNull()
  })

  it('offers a member About alone, with no course page and no partners', async () => {
    mount()
    await openMenu()
    expect(items()).toEqual([words.about])
    await closeMenu()
  })

  it('offers a moderator participation and settings, then the course page and the partners', async () => {
    mount({
      participation: { rows: [], weeks: [] },
      settings,
      coursePage: '/en/study/example',
      studyPath: '/en/study/example',
    })
    await openMenu()
    expect(items()).toEqual([
      words.about,
      messagesOf[locale].Participation.title,
      words.settingsForModerator,
      words.coursePage,
      words.studyPartner,
    ])
    expect(screen.getByRole('menuitem', { name: words.coursePage })).toHaveAttribute(
      'href',
      '/en/study/example',
    )
    await userEvent.click(screen.getByRole('menuitem', { name: words.studyPartner }))
    await waitFor(() => expect(screen.getAllByRole('menu')).toHaveLength(2))
    const partners = screen.getAllByRole('menu')[1]!
    expect(partners).toHaveTextContent(words.studyPartnerHint)
    expect(
      within(partners)
        .getAllByRole('menuitem')
        .map((item) => item.textContent),
    ).toEqual(partnerNames)
    await waitFor(() => {
      const [menu, flyout] = screen.getAllByRole('menu').map((m) => m.getBoundingClientRect())
      if (dir === 'ltr') expect(flyout!.right).toBeLessThanOrEqual(menu!.left + 1)
      else expect(flyout!.left).toBeGreaterThanOrEqual(menu!.right - 1)
    })
    await closeMenu()
  })

  it.each([
    ['about', () => words.about],
    ['participation', () => messagesOf[locale].Participation.title],
    ['settings', () => words.settingsForModerator],
  ])('opens %s once the menu is gone, and returns focus to the menu button', async (_n, label) => {
    mount({ participation: { rows: [], weeks: [] }, settings })
    await openMenu()
    await userEvent.click(screen.getByRole('menuitem', { name: label() }))
    await screen.findByRole('dialog', { name: label() })
    expect(screen.queryByRole('menu')).toBeNull()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), { timeout: 5000 })
    await waitFor(() => expect(menuButton()).toHaveFocus())
  })

  it.each([
    ['about', () => words.about],
    ['participation', () => messagesOf[locale].Participation.title],
    ['settings', () => words.settingsForModerator],
  ])(
    'on a phone, opens %s from the sheet and returns focus to the menu button',
    async (_n, label) => {
      await page.viewport(390, 844)
      mount({ participation: { rows: [], weeks: [] }, settings })
      await userEvent.click(menuButton())
      const sheet = await screen.findByRole('dialog', { name: words.menu })
      await userEvent.click(within(sheet).getByRole('button', { name: label() }))
      await screen.findByRole('dialog', { name: label() }, { timeout: 5000 })
      await waitFor(() => expect(screen.queryByRole('dialog', { name: words.menu })).toBeNull(), {
        timeout: 5000,
      })
      await userEvent.keyboard('{Escape}')
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), { timeout: 5000 })
      await waitFor(() => expect(menuButton()).toHaveFocus())
    },
  )

  it('on a phone, returns focus to the menu button when the sheet closes with no choice', async () => {
    await page.viewport(390, 844)
    mount()
    await userEvent.click(menuButton())
    await screen.findByRole('dialog', { name: words.menu })
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), { timeout: 5000 })
    await waitFor(() => expect(menuButton()).toHaveFocus())
  })

  it('on a phone, names the controls of the menu and About sheets in the page’s language', async () => {
    await page.viewport(390, 844)
    mount()
    const { close } = messagesOf[locale].Portal.sheet
    const { sheetExpand, sheetCollapse } = messagesOf[locale].SpacePost
    const named = (sheet: HTMLElement) => {
      expect(within(sheet).getByRole('button', { name: close })).toBeInTheDocument()
      expect(
        within(sheet).getByRole('button', {
          name: (name) => name === sheetExpand || name === sheetCollapse,
        }),
      ).toBeInTheDocument()
    }
    await userEvent.click(menuButton())
    const menu = await screen.findByRole('dialog', { name: words.menu })
    named(menu)
    await userEvent.click(within(menu).getByRole('button', { name: words.about }))
    named(await screen.findByRole('dialog', { name: words.about }, { timeout: 5000 }))
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), { timeout: 5000 })
  })

  it('on a phone, shows the menu in a sheet and drills in to the partners and back', async () => {
    await page.viewport(390, 844)
    mount({ studyPath: '/en/study/example' })
    await userEvent.click(menuButton())
    const sheet = await screen.findByRole('dialog', { name: words.menu })
    const opener = within(sheet).getByRole('button', { name: words.studyPartner })
    await userEvent.click(opener)
    const back = within(sheet).getByRole('button', { name: words.studyPartner })
    await waitFor(() => expect(back).toHaveFocus())
    expect(sheet).toHaveTextContent(words.studyPartnerHint)
    expect(within(sheet).getByRole('button', { name: partnerNames[0] })).toBeVisible()
    await userEvent.click(back)
    await waitFor(() =>
      expect(within(sheet).getByRole('button', { name: words.studyPartner })).toHaveFocus(),
    )
    expect(within(sheet).queryByRole('button', { name: partnerNames[0] })).toBeNull()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), { timeout: 5000 })
  })

  it('fills the head with the cover and keeps its box while the picture loads', async () => {
    const { container } = mount()
    const header = container.querySelector('header')!
    const before = header.getBoundingClientRect().height
    await waitFor(() => expect(container.querySelector('img')!.complete).toBe(true))
    expect(header.getBoundingClientRect().height).toBe(before)
    expect(before).toBeGreaterThanOrEqual(280)
    const fills = () => {
      const box = coverOf(container).getBoundingClientRect()
      const head = header.getBoundingClientRect()
      expect([box.left, box.top, box.width, box.height]).toEqual([
        head.left,
        head.top,
        head.width,
        head.height,
      ])
    }
    fills()
    await page.viewport(390, 844)
    await waitFor(() => {
      const head = header.getBoundingClientRect()
      expect(head.height / head.width).toBeCloseTo(5 / 4, 1)
    })
    fills()
  })

  it.each([
    [1280, 800],
    [390, 844],
  ])(
    'shows a long title whole at %spx, on the shade and clear of the menu',
    async (width, height) => {
      await page.viewport(width, height)
      const long = 'Seeing the unseen in the photographs of everyday life in Cairo '.repeat(3)
      const { container } = mount({ title: long })
      const heading = screen.getByRole('heading', { level: 1 })
      await waitFor(() => expect(container.querySelector('img')!.complete).toBe(true))
      expect(heading).toHaveTextContent(long.trim())
      expect(heading.scrollHeight).toBeLessThanOrEqual(heading.clientHeight + 1)
      const title = heading.getBoundingClientRect()
      const head = container.querySelector('header')!.getBoundingClientRect()
      expect(title.top).toBeGreaterThanOrEqual(head.top)
      expect(title.bottom).toBeLessThanOrEqual(head.bottom)
      expect(overlaps(title, menuButton().getBoundingClientRect())).toBe(false)
      const words = heading.parentElement!
      const shade = getComputedStyle(words, '::before')
      expect(shade.backgroundImage).toMatch(/^linear-gradient/)
      expect(words.getBoundingClientRect().top - parseFloat(shade.top)).toBeLessThan(title.top)
    },
  )

  it('dims the picture and draws every word in the light ink, on a square head', async () => {
    const { container } = mount()
    const header = container.querySelector('header')!
    expect(getComputedStyle(container.querySelector('img')!).filter).toContain('brightness(0.72)')
    expect(getComputedStyle(header).borderRadius).toBe('0px')
    for (const text of [
      screen.getByRole('heading', { level: 1 }),
      within(header).getByText(words.open),
    ])
      expect(getComputedStyle(text).color).toBe('rgb(238, 238, 236)')
  })

  it('prints the obsidian tile with no shade when the space has no cover', () => {
    const { container } = mount({ cover: null })
    const cover = coverOf(container)
    expect(cover.querySelector('img')).toBeNull()
    expect(cover.querySelector('[data-ink="obsidian"]')).not.toBeNull()
    const words = screen.getByRole('heading', { level: 1 }).parentElement!
    expect(getComputedStyle(words, '::before').content).toBe('none')
  })

  it('with reduced motion, opens the menu with no movement', async () => {
    await emulateMedia({ 'prefers-reduced-motion': 'reduce' })
    mount()
    await openMenu()
    expect(getComputedStyle(screen.getByRole('menu')).transform).toBe('none')
    await closeMenu()
  })

  it('rings the faces and the menu in a visible 2px outline under the keyboard', async () => {
    mount()
    const faces = screen.getByRole('button', { name: /5|٥/ })
    for (const target of [faces, menuButton()]) {
      await userEvent.tab()
      expect(target).toHaveFocus()
      const style = getComputedStyle(target)
      expect([style.outlineStyle, style.outlineWidth]).toEqual(['solid', '2px'])
      expect(style.outlineColor).toBe('rgb(238, 238, 236)')
    }
  })

  it('sets the menu on its own dark plate at the head’s top end, square, with no blur', () => {
    const { container } = mount()
    const header = container.querySelector('header')!.getBoundingClientRect()
    const button = menuButton().getBoundingClientRect()
    const style = getComputedStyle(menuButton())
    expect(button.width).toBe(32)
    expect(button.top - header.top).toBe(16)
    expect(dir === 'ltr' ? header.right - button.right : button.left - header.left).toBe(16)
    expect(style.backgroundColor).toBe('rgba(10, 10, 9, 0.82)')
    expect(style.borderRadius).toBe('0px')
    expect(style.backdropFilter).toBe('none')
  })
})
