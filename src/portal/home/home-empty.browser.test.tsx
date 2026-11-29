import { cleanup, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'

import '../../components/arc/foundation.css'
import '../theme/tokens.css'
import { IntlProvider, messagesOf } from '../../../testing/intl.test-utils'
import { renderWithNavigation } from '../../../testing/navigation.test-utils'
import { HomeSlotBox } from './card-boundary'
import { weekAgenda } from './week'
import { WeekCard } from './week-card'

const TODAY = '2034-10-11'
const STRETCHED_SLOT = 560

const LANGUAGES = [
  { locale: 'en', dir: 'ltr' },
  { locale: 'ar', dir: 'rtl' },
] as const

beforeEach(async () => {
  await page.viewport(1280, 800)
  document.head.insertAdjacentHTML(
    'beforeend',
    '<style data-test>*, ::before, ::after { box-sizing: border-box }</style>',
  )
})

afterEach(() => {
  cleanup()
  document.querySelector('style[data-test]')?.remove()
  document.documentElement.removeAttribute('dir')
})

describe.each(LANGUAGES)('an empty Home card ($locale)', ({ locale, dir }) => {
  const words = messagesOf[locale].Portal

  const mount = (dates: string[]) => {
    document.documentElement.dir = dir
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
        <div style={{ inlineSize: 420, blockSize: STRETCHED_SLOT, display: 'grid' }}>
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

  const offCentre = (title: string) => {
    const state = screen.getByRole('heading', { level: 3, name: title }).closest('section')!
    const holder = state.parentElement!
    const card = holder.parentElement!
    const slot = card.parentElement!
    const above = holder.previousElementSibling!.getBoundingClientRect().bottom
    const below =
      slot.getBoundingClientRect().bottom - parseFloat(getComputedStyle(slot).paddingBottom)
    const gap = parseFloat(getComputedStyle(card).rowGap)
    const box = state.getBoundingClientRect()
    expect(below - above).toBeGreaterThan(box.height + 40)
    const sides = holder.getBoundingClientRect()
    return {
      block: (box.top + box.bottom) / 2 - (above + gap + below) / 2,
      inline: (box.left + box.right) / 2 - (sides.left + sides.right) / 2,
    }
  }

  const expectCentred = (title: string) => {
    const { block, inline } = offCentre(title)
    expect(Math.abs(block)).toBeLessThanOrEqual(1)
    expect(Math.abs(inline)).toBeLessThanOrEqual(1)
  }

  it('gives a day with nothing an empty state in the middle of the room the card has left', async () => {
    mount([TODAY])
    const saturday = screen.getAllByRole('button', {
      name: new RegExp(`^${words.home.week.weekdays.sat} `),
    })
    await userEvent.click(saturday[0]!)
    expect(screen.getByText(words.home.week.emptyDayHint)).toBeVisible()
    expectCentred(words.home.week.emptyDay)
  })

  it('centres the empty week’s state too', () => {
    mount([])
    expectCentred(words.home.week.emptyWeek)
  })
})
