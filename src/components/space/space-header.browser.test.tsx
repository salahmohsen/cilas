import { cleanup, screen, waitFor, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, beforeEach, describe, expect, it, onTestFinished } from 'vitest'
import { page, userEvent } from 'vitest/browser'

import '@/components/arc/foundation.css'

import coverStyles from '@/components/cover.module.css'
import type { PersonCard } from '@/lib/space-members'

import { IntlProvider, messagesOf } from '../../../testing/intl.test-utils'
import { renderWithBrowserNavigation } from '../../../testing/browser-navigation.test-utils'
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
  } & Partial<ComponentProps<typeof SpaceMenu>>

  const header = ({ archived = false, title = 'Studio', ...menu }: Props) => {
    document.documentElement.dir = dir
    return (
      <IntlProvider locale={locale}>
        <div style={{ padding: 24 }}>
          <SpaceHeader
            title={title}
            cover={PICTURE}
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
  const mountAt = (search: string, props: Props = {}) => {
    const before = window.location.href
    onTestFinished(() => window.history.replaceState(null, '', before))
    window.history.replaceState(null, '', search)
    renderWithBrowserNavigation(header(props))
  }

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
  const dot = (archived: boolean) =>
    screen.getByRole('img', { name: archived ? words.archived : words.open })

  it.each([
    [false, 'oklch(0.76 0.19 148)'],
    [true, 'oklch(0.72 0 0)'],
  ])(
    'draws the status dot (archived: %s), focusable, with its words in a tooltip',
    async (archived, colour) => {
      mount({ archived })
      const mark = dot(archived)
      expect(getComputedStyle(mark, '::before').backgroundColor).toBe(colour)
      expect(mark).toHaveAttribute('tabindex', '0')
      mark.focus()
      expect(await screen.findByRole('tooltip', { hidden: true })).toHaveTextContent(
        archived ? words.archived : words.open,
      )
      expect(mark).not.toHaveAttribute('aria-describedby')
      mark.blur()
      await waitFor(() => expect(screen.queryByRole('tooltip', { hidden: true })).toBeNull())
    },
  )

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

  it.each([
    ['about', () => words.about],
    ['participation', () => messagesOf[locale].Participation.title],
    ['settings', () => words.settingsForModerator],
  ])('opens %s when the address asks, and drops the ask from it', async (panel, label) => {
    mountAt(`?tab=syllabus&panel=${panel}`, {
      participation: { rows: [], weeks: [] },
      settings,
    })
    await screen.findByRole('dialog', { name: label() }, { timeout: 5000 })
    await waitFor(() => expect(window.location.search).toBe('?tab=syllabus'))
  })

  it('opens no moderator panel for a member whose address asks for one', async () => {
    mountAt('?panel=settings')
    await waitFor(() => expect(window.location.search).toBe(''))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('keeps one height while the cover loads, and its height per width', async () => {
    const { container } = mount()
    const header = container.querySelector('header')!
    expect(header.getBoundingClientRect().height).toBe(300)
    await waitFor(() => expect(container.querySelector('img')!.complete).toBe(true))
    expect(header.getBoundingClientRect().height).toBe(300)
    await page.viewport(834, 800)
    await waitFor(() => expect(header.getBoundingClientRect().height).toBe(280))
    await page.viewport(390, 844)
    await waitFor(() => expect(header.getBoundingClientRect().height).toBe(320))
  })

  it('cuts a long title after two lines, with no tooltip', async () => {
    const long = 'Seeing the unseen in the photographs of everyday life in Cairo '.repeat(4)
    mount({ title: long })
    const heading = screen.getByRole('heading', { level: 1 })
    expect(heading.scrollHeight).toBeGreaterThan(heading.clientHeight + 1)
    expect(heading).toHaveTextContent(long.trim())
    expect(heading).not.toHaveAttribute('data-state')
  })

  it('draws one flat layer with more contrast', async () => {
    const { container } = mount()
    const scrim = container.querySelector(`.${coverStyles.scrim}`)!
    expect(getComputedStyle(scrim).backgroundImage).toContain('linear-gradient')
    await emulateMedia({ 'prefers-contrast': 'more' })
    await waitFor(() => expect(getComputedStyle(scrim).backgroundImage).toBe('none'))
  })

  it('with reduced motion, opens the menu with no movement', async () => {
    await emulateMedia({ 'prefers-reduced-motion': 'reduce' })
    mount()
    await openMenu()
    expect(getComputedStyle(screen.getByRole('menu')).transform).toBe('none')
    await closeMenu()
  })

  it('draws the menu button as blurred glass at the top end', () => {
    const { container } = mount()
    const header = container.querySelector(`.${styles.spaceHead}`)!.getBoundingClientRect()
    const button = menuButton().getBoundingClientRect()
    expect(button.width).toBe(40)
    expect(button.top - header.top).toBe(12)
    expect(dir === 'ltr' ? header.right - button.right : button.left - header.left).toBe(12)
    expect(getComputedStyle(menuButton()).backdropFilter).toBe('blur(8px)')
  })
})
