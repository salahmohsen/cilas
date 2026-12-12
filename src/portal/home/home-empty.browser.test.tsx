import { cleanup, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'

import '../../components/arc/foundation.css'
import '../../app/(frontend)/skin.css'
import '../theme/tokens.css'
import { IntlProvider, messagesOf } from '../../../testing/intl.test-utils'
import { renderWithNavigation } from '../../../testing/navigation.test-utils'
import { HomeSlotBox } from './card-boundary'
import { weekAgenda } from './week'
import { WeekCard } from './week-card'

const TODAY = '2034-10-11'

const LANGUAGES = [
  { locale: 'en', dir: 'ltr' },
  { locale: 'ar', dir: 'rtl' },
] as const

beforeEach(async () => {
  await page.viewport(1280, 800)
  document.head.insertAdjacentHTML(
    'beforeend',
    '<style data-test>*, ::before, ::after { box-sizing: border-box } .sr-only { position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%) }</style>',
  )
})

afterEach(() => {
  cleanup()
  document.querySelector('style[data-test]')?.remove()
  document.documentElement.removeAttribute('dir')
  document.documentElement.removeAttribute('lang')
})

describe.each(LANGUAGES)('an empty Home card ($locale)', ({ locale, dir }) => {
  const words = messagesOf[locale].Portal

  const mount = (dates: string[], width = 420) => {
    document.documentElement.dir = dir
    document.documentElement.lang = locale
    const meetings = dates.map((date) => ({
      key: date,
      item: 's1',
      kind: 'course' as const,
      type: 'thematic',
      title: 'Studio',
      href: null,
      date,
    }))
    return renderWithNavigation(
      <IntlProvider locale={locale}>
        <div style={{ inlineSize: width, display: 'grid' }}>
          <HomeSlotBox slot="week">
            <WeekCard
              week={weekAgenda(meetings, [], TODAY)}
              today={TODAY}
              markOf={() => undefined}
              rooms={null}
              locale={locale}
            />
          </HomeSlotBox>
        </div>
      </IntlProvider>,
    )
  }

  const expectOneLine = (sentence: string) => {
    const text = screen.getByText(sentence)
    expect(text).toBeVisible()
    expect(text.getBoundingClientRect().height).toBeGreaterThan(0)
    const line = parseFloat(getComputedStyle(text).lineHeight)
    expect(text.getBoundingClientRect().height).toBeLessThan(line * 1.5)
  }

  it('says a day with nothing in one line', async () => {
    mount([TODAY])
    const saturday = screen.getAllByRole('button', {
      name: new RegExp(`^${words.home.week.weekdays.sat} `),
    })
    await userEvent.click(saturday[0]!)
    expectOneLine(words.home.week.emptyDay)
  })

  it('says an empty week in one line', () => {
    mount([])
    expectOneLine(words.home.week.emptyWeek)
  })

  it('draws a flat 7-day hairline strip whose pressed day has solid ink fill and no thick border', () => {
    mount([TODAY], 560)
    const pressed = screen
      .getAllByRole('button')
      .find((b) => b.getAttribute('aria-pressed') === 'true')!
    const strip = pressed.parentElement!
    expect(getComputedStyle(strip).borderTopWidth).toBe('1px')
    expect(getComputedStyle(strip).borderRadius).toBe('0px')
    expect(getComputedStyle(pressed).borderTopWidth).toBe('0px')
    expect(pressed.getBoundingClientRect().height).toBeGreaterThanOrEqual(50)
  })

  it('keeps every day name inside its button at 320px', async () => {
    await page.viewport(320, 700)
    mount([TODAY], 286)
    const days = screen.getAllByRole('button').filter((b) => b.hasAttribute('aria-pressed'))
    expect(days).toHaveLength(7)
    for (const day of days)
      for (const label of day.querySelectorAll('span > span')) {
        const [from, to] = [label.getBoundingClientRect(), day.getBoundingClientRect()]
        expect(from.left).toBeGreaterThanOrEqual(to.left - 0.5)
        expect(from.right).toBeLessThanOrEqual(to.right + 0.5)
      }
  })
})
