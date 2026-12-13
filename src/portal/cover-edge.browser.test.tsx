import { cleanup, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'

import '@/components/arc/foundation.css'
import '../app/(frontend)/skin.css'

import spaceStyles from '@/components/space/space.module.css'
import { SpaceHeader } from '@/components/space/space-header'

import { IntlProvider } from '../../testing/intl.test-utils'
import { emulateMedia } from '../../testing/media.test-utils'
import { renderWithNavigation } from '../../testing/navigation.test-utils'
import { unopenedSpacePanels } from '../../testing/space-panels.test-utils'
import homeStyles from './home/home.module.css'
import { NextSessionCard } from './home/next-session-card'
import { SpacePanelsProvider } from './home/space-panels'
import { SpacesCard } from './home/spaces-card'
import { spaceRow } from './nav/space-link.test-utils'
import { SidebarNextCard } from './nav/sidebar-next-card'
import shellStyles from './nav/shell.module.css'

const NONE = 'rgba(0, 0, 0, 0)'
const PAGE_GREY = 20

const WHITE_COVER_WHERE_A_RIM_SHOWS_MOST = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="320"><rect width="600" height="320" fill="white"/></svg>',
)}`

const meeting = {
  key: 'one',
  title: 'Studio',
  date: '2034-10-05',
  cover: { url: WHITE_COVER_WHERE_A_RIM_SHOWS_MOST, alt: '' },
}

const outlineStray = async (
  element: HTMLElement,
  { quarter, page: ground, sign }: { quarter: 'top' | 'bottom'; page: number; sign: 1 | -1 },
) => {
  const shot = await page.elementLocator(element).screenshot({ base64: true, save: false })
  const image = new Image()
  image.src = `data:image/png;base64,${shot}`
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = image.width
  canvas.height = image.height
  const context = canvas.getContext('2d')!
  context.drawImage(image, 0, 0)
  const { data, width, height } = context.getImageData(0, 0, image.width, image.height)
  const level = (x: number, y: number) => data[(y * width + x) * 4]!
  const radius =
    parseFloat(getComputedStyle(element).borderBottomLeftRadius) *
    (width / element.getBoundingClientRect().width)
  let rim = 0
  const from = quarter === 'top' ? 0 : Math.round(height * 0.75)
  const to = quarter === 'top' ? Math.round(height * 0.25) : height
  for (let y = from; y < to; y++)
    for (let x = 0; x < width; x++) {
      const fromCentre = { x: x + 0.5 - width / 2, y: y + 0.5 - height / 2 }
      const dx = Math.abs(fromCentre.x) - (width / 2 - radius)
      const dy = Math.abs(fromCentre.y) - (height / 2 - radius)
      const outline =
        Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - radius
      if (outline < -1.5 || outline > 0.5) continue
      const normal =
        dx > 0 && dy > 0
          ? { x: dx / Math.hypot(dx, dy), y: dy / Math.hypot(dx, dy) }
          : dx > dy
            ? { x: 1, y: 0 }
            : { x: 0, y: 1 }
      const inside = level(
        Math.round(x - Math.sign(fromCentre.x) * normal.x * 3),
        Math.round(y - Math.sign(fromCentre.y) * normal.y * 3),
      )
      const bound = sign > 0 ? Math.max(inside, ground) : Math.min(inside, ground)
      rim = Math.max(rim, sign * (level(x, y) - bound))
    }
  return rim
}

const SURFACES: [string, string, ReactNode][] = [
  [
    'the space page’s cover head',
    `.${spaceStyles.spaceHead}`,
    <SpaceHeader
      key="header"
      title="Studio"
      kind="course"
      cover={WHITE_COVER_WHERE_A_RIM_SHOWS_MOST}
      archived={false}
      members={null}
      menu={null}
    />,
  ],
  [
    'a Your spaces tile’s cover',
    `.${homeStyles.art}`,
    <SpacePanelsProvider key="tile" actions={unopenedSpacePanels}>
      <SpacesCard
        spaces={[
          {
            ...spaceRow({ label: 'Studio', cover: WHITE_COVER_WHERE_A_RIM_SHOWS_MOST }),
            kind: 'course',
            lastActivity: null,
            menu: { moderator: false, coursePage: null, studyPath: null },
          },
        ]}
        student={false}
        locale="en"
      />
    </SpacePanelsProvider>,
  ],
  [
    'the sidebar’s Next session card',
    `.${shellStyles.nextCard}`,
    <SidebarNextCard
      key="card"
      group={[{ ...meeting, href: null, item: 's1', kind: 'course', type: 'thematic' }]}
      href="#calendar"
      empty="Open"
      locale="en"
    />,
  ],
  [
    'Home’s Next session cover',
    `.${homeStyles.nextMedia}`,
    <NextSessionCard
      key="next"
      group={[{ ...meeting, link: null }]}
      reach="own"
      view="student"
      browse={false}
      locale="en"
    />,
  ],
]

afterEach(cleanup)

describe.each(SURFACES)('%s', (_name, selector, surface) => {
  const mount = async (ground = PAGE_GREY) => {
    await page.viewport(700, 700)
    const { container } = renderWithNavigation(
      <IntlProvider locale="en">
        <div
          style={{
            inlineSize: 600,
            padding: 8,
            background: `rgb(${ground} ${ground} ${ground})`,
          }}
        >
          {surface}
        </div>
      </IntlProvider>,
    )
    return container.querySelector<HTMLElement>(selector)!
  }
  const edgeOf = (element: Element) => {
    const style = getComputedStyle(element)
    return {
      border: [
        style.borderTopWidth,
        style.borderRightWidth,
        style.borderBottomWidth,
        style.borderLeftWidth,
      ],
      shadow: style.boxShadow,
      outline: [style.outlineStyle, style.outlineWidth, style.outlineColor],
    }
  }

  it('shows no edge', async () => {
    expect(edgeOf(await mount())).toEqual({
      border: ['0px', '0px', '0px', '0px'],
      shadow: 'none',
      outline: ['solid', '1px', NONE],
    })
  })

  const loaded = (element: Element) =>
    waitFor(() => {
      const picture = element.querySelector('img')!
      expect(picture.complete && picture.naturalWidth > 0).toBe(true)
    })

  it('draws no light rim round its rounded edge on a dark page', async () => {
    const element = await mount()
    await loaded(element)
    expect(
      await outlineStray(element, { quarter: 'bottom', page: PAGE_GREY, sign: 1 }),
    ).toBeLessThanOrEqual(12)
  })

  it.each(['top', 'bottom'] as const)(
    'draws no dark line round the %s of a cover on a dark page',
    async (quarter) => {
      const element = await mount()
      await loaded(element)
      expect(
        await outlineStray(element, { quarter, page: PAGE_GREY, sign: -1 }),
      ).toBeLessThanOrEqual(3)
    },
  )

  it('draws no dark line round a light cover on a light page', async () => {
    const element = await mount(255)
    await loaded(element)
    expect(
      await outlineStray(element, { quarter: 'top', page: 255, sign: -1 }),
    ).toBeLessThanOrEqual(12)
  })

  it('keeps an edge for forced colours to draw', async () => {
    await emulateMedia({ 'forced-colors': 'active' })
    expect(getComputedStyle(await mount()).outlineColor).not.toBe(NONE)
  })

  it('still rings what takes keyboard focus in it', async () => {
    const element = await mount()
    await userEvent.tab()
    const focused = document.activeElement!
    if (focused === document.body) return
    const style = getComputedStyle(focused)
    expect([style.outlineStyle, style.outlineWidth]).toEqual(['solid', '2px'])
    expect(style.outlineColor).not.toBe(NONE)
    expect(element.isConnected).toBe(true)
  })
})
