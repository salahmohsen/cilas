import { cleanup, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'

import '../../components/arc/foundation.css'
import '../../app/(frontend)/skin.css'
import '../theme/tokens.css'
import type { SpacePanelData, SpacePanelResult } from '@/actions/load-space-panel'
import { LiveRegion } from '@/portal/feedback/announce'

import { renderWithBrowserNavigation } from '../../../testing/browser-navigation.test-utils'
import { contrastOf } from '../../../testing/contrast.test-utils'
import { IntlProvider, messagesOf, renderWithIntl } from '../../../testing/intl.test-utils'
import { emulateMedia } from '../../../testing/media.test-utils'
import { mouse } from '../../../testing/pointer.test-utils'
import { unopenedSpacePanels } from '../../../testing/space-panels.test-utils'
import { spaceRow } from '@/portal/nav/space-link.test-utils'
import { HomeCardSkeleton, HomeSlotBox } from './card-boundary'
import coverStyles from '@/components/cover.module.css'
import styles from './home.module.css'
import { SpacePanelsProvider, type SpacePanelActions } from './space-panels'
import { SpacesCard, type SpaceCardData } from './spaces-card'

const PICTURE = 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw=='
const THREE_LINES =
  'Critical theory, contemporary art and the archive of everyday life in Cairo and its markets'
const LONG = 'Critical theory, contemporary art and the archive of everyday life in Cairo '.repeat(
  4,
)

const tileData = (overrides: Partial<SpaceCardData> = {}) =>
  ({
    ...spaceRow({ label: 'Studio', cover: PICTURE }),
    kind: 'course',
    lastActivity: null,
    menu: { moderator: false, coursePage: null, studyPath: null },
    ...overrides,
  }) satisfies SpaceCardData

const LANGUAGES = [
  { locale: 'en', dir: 'ltr' },
  { locale: 'ar', dir: 'rtl' },
] as const

const tileOf = (name: string | RegExp = /Studio/) => screen.getByRole('link', { name })
const part = (tile: Element, selector: string) => tile.querySelector<HTMLElement>(selector)!
const nameOf = (tile: Element) => part(tile, `.${styles.spaceName}`)
const artOf = (tile: Element) => part(tile, `.${styles.art}`)
const kindOf = (tile: Element) => part(tile, '[data-space-kind]')
const rect = (element: Element) => element.getBoundingClientRect()
const linesOf = (element: HTMLElement) =>
  Math.round(element.clientHeight / parseFloat(getComputedStyle(element).lineHeight))
const tooltip = () => screen.queryByRole('tooltip', { hidden: true })
const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve))
const away = () => mouse.move({ x: 1100, y: 700 })

beforeEach(async () => {
  await page.viewport(1200, 800)
  await emulateMedia({ 'prefers-reduced-motion': 'no-preference' })
  await away()
})

afterEach(async () => {
  cleanup()
  document.documentElement.removeAttribute('dir')
})

describe.each(LANGUAGES)('Your spaces tiles ($locale)', ({ locale, dir }) => {
  const render = (spaces: SpaceCardData[], width = 600) => {
    document.documentElement.dir = dir
    return renderWithIntl(
      <div data-page="spaces" style={{ inlineSize: width }}>
        <HomeSlotBox slot="spaces">
          <SpacePanelsProvider actions={unopenedSpacePanels}>
            <SpacesCard spaces={spaces} student={false} locale={locale} />
          </SpacePanelsProvider>
        </HomeSlotBox>
      </div>,
      { locale },
    )
  }
  const rtl = dir === 'rtl'
  const inset = (side: 'start' | 'end', box: DOMRect, tile: DOMRect) =>
    (side === 'start') !== rtl ? box.left - tile.left : tile.right - box.right

  it('fills the tile with the cover, and puts the kind at the top start and the count at the top end', () => {
    render([tileData({ unread: 3 })])
    const tile = rect(tileOf())
    expect(tile.width).toBe(208)
    expect(tile.height).toBe(200)
    expect(rect(artOf(tileOf()))).toEqual(tile)
    const kind = rect(kindOf(tileOf()))
    expect(kind.height).toBe(20)
    expect(kind.top - tile.top).toBeCloseTo(10, 0)
    expect(inset('start', kind, tile)).toBeCloseTo(10, 0)
    const count = rect(part(tileOf(), `.${styles.unread}`))
    expect(count.top - tile.top).toBeCloseTo(10, 0)
    expect(inset('end', count, tile)).toBeCloseTo(10, 0)
    const circle = getComputedStyle(part(tileOf(), `.${styles.unread} > span`))
    expect(circle.borderTopStyle).toBe('none')
    expect(circle.boxShadow).toBe('none')
  })

  it('draws the kind as blurred dark glass that reads at 4.5:1 over a white cover', () => {
    render([tileData()])
    const badge = kindOf(tileOf())
    expect(badge).toHaveTextContent(messagesOf[locale].Portal.home.spaceKind.course)
    expect(getComputedStyle(badge).backdropFilter).toBe('blur(8px)')
    expect(contrastOf(badge, 'white')).toBeGreaterThanOrEqual(4.5)
  })

  it('names an archived space Archived', () => {
    render([tileData({ archived: true })])
    expect(kindOf(tileOf())).toHaveTextContent(messagesOf[locale].Portal.home.spaceKind.archived)
  })

  it('gives a space with no cover a dark patterned ground', () => {
    render([tileData(), tileData({ label: 'Bare', cover: null })])
    expect(getComputedStyle(artOf(tileOf(/Bare/))).backgroundImage).toContain(
      'repeating-linear-gradient',
    )
    expect(getComputedStyle(artOf(tileOf())).backgroundImage).toBe('none')
  })

  it('zooms the cover and lifts the tile on hover and on keyboard focus', async () => {
    render([tileData()])
    const image = () => getComputedStyle(part(tileOf(), 'img'))
    expect(image().scale).toBe('none')
    await userEvent.hover(tileOf())
    await waitFor(() => expect(image().scale).toBe('1.04'), { timeout: 5000 })
    await waitFor(() => expect(getComputedStyle(tileOf()).translate).toBe('0px -2px'))
    await away()
    await waitFor(() => expect(image().scale).toBe('none'), { timeout: 5000 })
    await userEvent.tab()
    await userEvent.tab()
    expect(tileOf()).toHaveFocus()
    await waitFor(() => expect(image().scale).toBe('1.04'), { timeout: 5000 })
    expect(getComputedStyle(tileOf()).outlineStyle).not.toBe('none')
  })

  it('with reduced motion, neither zooms nor lifts', async () => {
    await emulateMedia({ 'prefers-reduced-motion': 'reduce' })
    render([tileData()])
    await userEvent.hover(tileOf())
    await nextFrame()
    expect(getComputedStyle(part(tileOf(), 'img')).scale).toBe('none')
    expect(getComputedStyle(tileOf()).translate).toBe('none')
  })

  it('underlines nothing on hover or focus, even where links are underlined', async () => {
    const underline = document.createElement('style')
    underline.textContent = 'a:hover, a:focus-visible { text-decoration: underline }'
    document.head.prepend(underline)
    render([tileData()])
    const lines = () =>
      [tileOf(), ...tileOf().querySelectorAll('*')].map(
        (element) => getComputedStyle(element).textDecorationLine,
      )
    await userEvent.hover(tileOf())
    expect(new Set(lines())).toEqual(new Set(['none']))
    await away()
    await userEvent.tab()
    await userEvent.tab()
    expect(new Set(lines())).toEqual(new Set(['none']))
    underline.remove()
  })

  it('with more contrast, draws one flat dark layer instead of the gradient', async () => {
    render([tileData()])
    const shade = () => getComputedStyle(part(tileOf(), `.${coverStyles.scrim}`))
    expect(shade().backgroundImage).toContain('linear-gradient')
    await emulateMedia({ 'prefers-contrast': 'more' })
    await waitFor(() => expect(shade().backgroundImage).toBe('none'))
    expect(shade().backgroundColor).toBe('oklch(0 0 0 / 0.85)')
  })

  it('sits a short name on the activity line, with no tooltip', async () => {
    render([tileData()])
    const activity = tileOf().querySelector(`.${styles.fact}`)!
    expect(rect(activity).top - rect(nameOf(tileOf())).bottom).toBeCloseTo(8, 0)
    tileOf().focus()
    await nextFrame()
    expect(tooltip()).toBeNull()
  })

  it('shows a name of three lines whole, with no tooltip', async () => {
    render([tileData({ label: THREE_LINES })])
    const tile = tileOf(/Critical theory/)
    const name = nameOf(tile)
    expect(linesOf(name)).toBe(3)
    expect(name.scrollHeight).toBeLessThanOrEqual(name.clientHeight + 1)
    tile.focus()
    await nextFrame()
    expect(tooltip()).toBeNull()
  })

  it('fills the room the tile has left with a long name, cuts it there and shows it whole in a tooltip for the eyes', async () => {
    render([tileData({ label: LONG })])
    const tile = tileOf(/Critical theory/)
    const name = nameOf(tile)
    const activity = part(tile, `.${styles.fact}`)
    expect(linesOf(name)).toBeGreaterThan(3)
    expect(name.scrollHeight).toBeGreaterThan(name.clientHeight + 1)
    expect(rect(name).top).toBeGreaterThanOrEqual(rect(kindOf(tile)).bottom)
    expect(rect(activity).top - rect(name).bottom).toBeCloseTo(8, 0)
    expect(tile.textContent).toContain(LONG)
    tile.focus()
    await waitFor(() => expect(tooltip()).toHaveTextContent(LONG.trim()))
    expect(tile).not.toHaveAttribute('aria-describedby')
  })

  it('holds the same height as its placeholder', () => {
    const { container } = render([tileData()])
    const card = rect(part(container, 'section')).height
    cleanup()
    const placeholder = renderWithIntl(
      <div data-page="spaces">
        <div className={styles.bento}>
          <HomeSlotBox slot="spaces">
            <HomeCardSkeleton slot="spaces" />
          </HomeSlotBox>
        </div>
      </div>,
      { locale },
    )
    expect(
      Math.abs(rect(part(placeholder.container, `.${styles.skeleton}`)).height - card),
    ).toBeLessThanOrEqual(2)
  })

  const trackOf = (container: HTMLElement) =>
    container.querySelector<HTMLElement>('[data-scrollbars] > [data-axis="x"]')!
  const shown = (track: HTMLElement) =>
    getComputedStyle(track).display !== 'none' && getComputedStyle(track).opacity === '1'
  const viewport = () =>
    screen.getByRole('region', { name: messagesOf[locale].Portal.home.spacesList })
  const overSpaces = () => userEvent.hover(viewport())

  it('hides the scrollbar at rest and shows it on hover when the row overflows', async () => {
    const { container } = render(
      Array.from({ length: 6 }, (_, index) => tileData({ label: `Studio ${index}` })),
    )
    await waitFor(() => expect(trackOf(container)).not.toHaveAttribute('data-hidden'))
    expect(getComputedStyle(trackOf(container)).opacity).toBe('0')
    await overSpaces()
    await waitFor(() => expect(shown(trackOf(container))).toBe(true))
    expect(viewport()).toHaveAttribute('tabindex', '0')
  })

  it('shows no scrollbar on hover when every space fits', async () => {
    const { container } = render([tileData()])
    await overSpaces()
    await nextFrame()
    expect(getComputedStyle(trackOf(container)).display).toBe('none')
  })
})

describe.each(LANGUAGES)('a space tile’s context menu ($locale)', ({ locale, dir }) => {
  const words = messagesOf[locale].Spaces
  const course = '/en/study/studio'
  const member = { moderator: false, coursePage: course, studyPath: null }
  const moderator = { moderator: true, coursePage: course, studyPath: course }

  const mount = (menu: SpaceCardData['menu'], actions: SpacePanelActions = unopenedSpacePanels) => {
    document.documentElement.dir = dir
    renderWithBrowserNavigation(
      <IntlProvider locale={locale}>
        <LiveRegion />
        <div style={{ inlineSize: 600, paddingInline: 300 }}>
          <SpacePanelsProvider actions={actions}>
            <SpacesCard
              spaces={[tileData({ id: 7, href: '/en/tower/course/studio', menu })]}
              student={false}
              locale={locale}
            />
          </SpacePanelsProvider>
        </div>
      </IntlProvider>,
    )
    return tileOf()
  }
  const rows = () => screen.getAllByRole('menuitem').map((row) => row.textContent)
  const shut = () => waitFor(() => expect(screen.queryByRole('menu')).toBeNull())

  it.each([
    ['a right click', (tile: Element) => userEvent.click(tile, { button: 'right' })],
    ['Shift+F10', () => userEvent.keyboard('{Shift>}{F10}{/Shift}')],
    ['the context menu key', () => userEvent.keyboard('{ContextMenu}')],
  ])('opens on %s, and Escape gives focus back to the tile', async (_how, ask) => {
    const tile = mount(member)
    tile.focus()
    await ask(tile)
    expect(await screen.findByRole('menu')).toHaveAccessibleName(words.menu)
    await userEvent.keyboard('{Escape}')
    await shut()
    await waitFor(() => expect(tile).toHaveFocus())
  })

  it('offers a member About, and the course page as a link', async () => {
    const tile = mount(member)
    await userEvent.click(tile, { button: 'right' })
    await screen.findByRole('menu')
    expect(rows()).toEqual([words.about, words.coursePage])
    expect(screen.getByRole('menuitem', { name: words.about })).not.toHaveAttribute('href')
    expect(screen.getByRole('menuitem', { name: words.coursePage })).toHaveAttribute('href', course)
  })

  it('offers a moderator the panels too, and the study partners in a submenu on the far side', async () => {
    const tile = mount(moderator)
    await userEvent.click(tile, { button: 'right' })
    await screen.findByRole('menu')
    expect(rows()).toEqual([
      words.about,
      messagesOf[locale].Participation.title,
      words.settingsForModerator,
      words.coursePage,
      words.studyPartner,
    ])
    expect(screen.getByRole('menuitem', { name: words.settingsForModerator })).not.toHaveAttribute(
      'href',
    )
    screen.getByRole('menuitem', { name: words.studyPartner }).focus()
    await userEvent.keyboard(dir === 'rtl' ? '{ArrowLeft}' : '{ArrowRight}')
    await waitFor(() => expect(screen.getAllByRole('menu')).toHaveLength(2))
    await waitFor(() => {
      const [parent, child] = screen.getAllByRole('menu').map(rect)
      if (dir === 'ltr') expect(child!.left).toBeGreaterThanOrEqual(parent!.right - 1)
      else expect(child!.right).toBeLessThanOrEqual(parent!.left + 1)
    })
  })

  const READ = `Read for the ${locale} tile`
  const DATA = {
    about: {
      panel: 'about',
      about: { custom: READ, description: undefined, fallback: '' },
      references: {},
      posting: 'open',
      notice: [{ title: '', text: 'Only members read this.' }],
      digest: null,
      place: null,
    },
    participation: {
      panel: 'participation',
      numbers: {
        rows: [{ personId: 1, name: READ, posts: 2, comments: 1, reactions: 0, lastVisit: null }],
        weeks: [{ start: '2026-11-23T00:00:00Z', posts: 2, comments: 1 }],
      },
      now: '2026-11-29T12:00:00Z',
    },
    settings: {
      panel: 'settings',
      settings: {
        space: 7,
        posting: 'open',
        events: 'members',
        archived: false,
        about: READ,
        aboutDefault: '',
        rules: '',
        rulesDefault: '',
      },
    },
  } satisfies Record<string, SpacePanelData>
  const PANELS = [
    ['about', () => words.about],
    ['participation', () => messagesOf[locale].Participation.title],
    ['settings', () => words.settingsForModerator],
  ] as const

  const host = (
    answer: (panel: keyof typeof DATA) => Promise<SpacePanelResult> = async (panel) => ({
      ok: true,
      data: DATA[panel],
    }),
  ) => {
    const reads: unknown[][] = []
    const saves: FormData[] = []
    const actions: SpacePanelActions = {
      loadSpacePanel: async (space, panel, language) => {
        reads.push([space, panel, language])
        return answer(panel)
      },
      saveSettings: async (form) => {
        saves.push(form)
        return { status: 'ok' }
      },
      saveDigest: unopenedSpacePanels.saveDigest,
    }
    return { reads, saves, actions }
  }
  const choose = async (tile: HTMLElement, label: string) => {
    tile.focus()
    await userEvent.keyboard('{Shift>}{F10}{/Shift}')
    await screen.findByRole('menu')
    await userEvent.click(screen.getByRole('menuitem', { name: label }))
  }
  const panelOf = (label: string) => screen.findByRole('dialog', { name: label }, { timeout: 5000 })
  const closed = () =>
    waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), { timeout: 5000 })

  it.each(PANELS)(
    'opens %s in place with what was read, and Escape gives focus back to the tile',
    async (panel, label) => {
      const { reads, actions } = host()
      const tile = mount(moderator, actions)
      const address = window.location.href
      await choose(tile, label())
      const dialog = await panelOf(label())
      await waitFor(() => {
        if (panel === 'settings') expect(within(dialog).getByDisplayValue(READ)).toBeVisible()
        else expect(dialog).toHaveTextContent(READ)
      })
      expect(reads).toEqual([[7, panel, locale]])
      expect(window.location.href).toBe(address)
      expect(screen.queryByRole('menu')).toBeNull()
      expect(dialog.contains(document.activeElement)).toBe(true)
      await userEvent.keyboard('{Escape}')
      await closed()
      await waitFor(() => expect(tile).toHaveFocus())
    },
  )

  it('draws a course description in the About, with its links', async () => {
    const textNode = (value: string) => ({ type: 'text', text: value, format: 0, version: 1 })
    const link = (fields: object, label: string) => ({
      type: 'link',
      fields,
      children: [textNode(label)],
      version: 3,
    })
    const description = {
      root: {
        type: 'root',
        version: 1,
        direction: null,
        format: '' as const,
        indent: 0,
        children: [
          {
            type: 'paragraph',
            version: 1,
            children: [
              textNode(`${READ}, from the course. `),
              link({ linkType: 'custom', url: 'https://example.org/reading' }, 'Reading'),
              link({ linkType: 'internal', doc: { relationTo: 'articles', value: 3 } }, 'Essay'),
            ],
          },
        ],
      },
    }
    const { actions } = host(async () => ({
      ok: true,
      data: {
        ...DATA.about,
        about: { custom: '', description, fallback: 'Fallback line' },
        references: {
          'articles:3': {
            href: '/articles/essay',
            preview: { kind: 'article', title: 'Essay' },
          },
        } as never,
      },
    }))
    const tile = mount(member, actions)
    await choose(tile, words.about)
    const dialog = await panelOf(words.about)
    await waitFor(() => expect(dialog).toHaveTextContent(`${READ}, from the course.`))
    expect(dialog).not.toHaveTextContent('Fallback line')
    expect(within(dialog).getByRole('link', { name: 'Reading' })).toHaveAttribute(
      'href',
      'https://example.org/reading',
    )
    expect(within(dialog).getByRole('link', { name: 'Essay' })).toHaveAttribute(
      'href',
      expect.stringMatching(/\/articles\/essay$/),
    )
  })

  it('reads the settings again after a save, and again on the next opening', async () => {
    const { reads, saves, actions } = host()
    const tile = mount(moderator, actions)
    await choose(tile, words.settingsForModerator)
    const dialog = await panelOf(words.settingsForModerator)
    await userEvent.click(within(dialog).getByRole('button', { name: words.saveSettings }))
    await waitFor(() => expect(reads).toHaveLength(2))
    expect(saves.map((form) => form.get('space'))).toEqual(['7'])
    await userEvent.keyboard('{Escape}')
    await closed()
    await choose(tile, words.settingsForModerator)
    await panelOf(words.settingsForModerator)
    expect(reads).toHaveLength(3)
  })

  it('says on the tile that a panel is on its way', async () => {
    let answer!: (result: SpacePanelResult) => void
    const { actions } = host(() => new Promise((resolve) => (answer = resolve)))
    const tile = mount(member, actions)
    await choose(tile, words.about)
    const { panelOpening } = messagesOf[locale].Portal.home
    await waitFor(() => expect(tile).toHaveTextContent(panelOpening))
    expect(screen.queryByRole('dialog')).toBeNull()
    answer({ ok: true, data: DATA.about })
    await panelOf(words.about)
    expect(tile).not.toHaveTextContent(panelOpening)
  })

  it('says and announces that a refused panel did not open, with focus on the tile', async () => {
    const { actions } = host(async () => ({ ok: false, error: 'refused' }))
    const tile = mount(moderator, actions)
    await choose(tile, messagesOf[locale].Participation.title)
    const { panelFailed } = messagesOf[locale].Portal.home
    await waitFor(() => expect(tile).toHaveTextContent(panelFailed))
    await waitFor(() =>
      expect(document.querySelector('[data-portal-live]')).toHaveTextContent(panelFailed),
    )
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(tile).toHaveFocus()
  })

  it('opens at the pointer', async () => {
    const tile = mount(member)
    await userEvent.click(tile, { button: 'right', position: { x: 60, y: 40 } })
    const menu = await screen.findByRole('menu')
    const at = { x: rect(tile).left + 60, y: rect(tile).top + 40 }
    await waitFor(() => {
      expect(Math.abs((dir === 'rtl' ? rect(menu).right : rect(menu).left) - at.x)).toBeLessThan(12)
      expect(Math.abs(rect(menu).top - at.y)).toBeLessThan(12)
    })
  })

  it('leaves a plain click to the link', async () => {
    const tile = mount(member)
    let followed = false
    tile.addEventListener('click', (event) => {
      followed = !event.defaultPrevented
      event.preventDefault()
    })
    await userEvent.click(tile)
    expect(followed).toBe(true)
    expect(screen.queryByRole('menu')).toBeNull()
  })
})
