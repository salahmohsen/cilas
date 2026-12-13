import { cleanup, render } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { createFormatter, createTranslator } from 'next-intl'
import { afterEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'

import '../../components/arc/foundation.css'
import '../../app/(frontend)/skin.css'
import '../../app/(frontend)/public-theme.css'
import '../theme/tokens.css'
import { formatsOf } from '@/i18n/formats'
import { CAIRO } from '@/lib/cairo-day'
import { messagesOf } from '../../../testing/intl.test-utils'
import { mockNetwork } from '../../../testing/msw-browser.test-utils'
import { ListCard, ListLine, type RowIntl } from './list-row'
import styles from './lists.module.css'
import type { ListRow } from './rows'

mockNetwork(http.get('/_next/image', () => new HttpResponse(null, { status: 404 })))

const LONG_ARABIC = 'ابتثجحخدذرزسشصضطظعغفقكلمنهوي'.repeat(5).slice(0, 120)

const ROW: ListRow = {
  id: 7,
  collection: 'articles',
  key: 'published_edits_declined',
  group: 'inProgress',
  title: LONG_ARABIC,
  cover: null,
  updatedAt: '2026-11-20T12:00:00Z',
  waitingSince: '2026-11-19T12:00:00Z',
  owners: ['A writer with a long name', 'Another writer'],
  tier: 'community',
  course: null,
}

const intlOf = (locale: 'en' | 'ar') =>
  ({
    t: createTranslator({
      locale,
      messages: messagesOf[locale],
      namespace: 'Portal',
      formats: formatsOf(locale),
      timeZone: CAIRO,
    }),
    tStudy: createTranslator({
      locale,
      messages: messagesOf[locale],
      namespace: 'Study.filters',
      formats: formatsOf(locale),
      timeZone: CAIRO,
    }),
    format: createFormatter({ locale, timeZone: CAIRO }),
    locale,
    now: new Date('2026-11-22T12:00:00Z'),
  }) as unknown as RowIntl

const renderRow = (locale: 'en' | 'ar', row: ListRow = ROW, view: 'grid' | 'list' = 'grid') => {
  document.documentElement.setAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
  const Row = view === 'grid' ? ListCard : ListLine
  const view_ = render(
    <div className={`${styles.page} ${styles.view}`}>
      <ol
        className={view === 'grid' ? 'pub-study-grid' : 'pub-reveal-rows'}
        data-fit={view === 'grid' || undefined}
      >
        <Row row={row} viewer="admin" {...intlOf(locale)} />
      </ol>
    </div>,
  )
  return view_.container.querySelector('li')!
}

const center = (box: DOMRect) => [box.left + box.width / 2, box.top + box.height / 2] as const

afterEach(() => {
  cleanup()
  document.documentElement.removeAttribute('dir')
})

describe('ListCard layout', () => {
  for (const width of [390, 1440])
    for (const locale of ['ar', 'en'] as const)
      it(`a 120-character Arabic title with no space takes at most two lines at ${width} (${locale})`, async () => {
        await page.viewport(width, 900)
        const row = renderRow(locale)
        const title = row.querySelector<HTMLElement>('a[data-row-title] > span')!
        expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth)
        const style = getComputedStyle(title)
        expect(style.webkitLineClamp).toBe('2')
        const line = parseFloat(style.lineHeight)
        expect(title.getBoundingClientRect().height).toBeLessThanOrEqual(line * 2 + 0.5)
        expect(title.scrollHeight).toBeGreaterThan(title.clientHeight)
      })

  it('an Arabic card puts a Latin title at the inline start, on the right', async () => {
    await page.viewport(390, 900)
    const link = renderRow('ar', { ...ROW, title: 'Notes on method' }).querySelector(
      'a[data-row-title]',
    )!
    const box = link.querySelector('bdi')!.getBoundingClientRect()
    expect(link.getBoundingClientRect().right - box.right).toBeLessThan(2)
  })

  for (const locale of ['ar', 'en'] as const)
    it(`the line and its one tag fit at 320 (${locale})`, async () => {
      await page.viewport(320, 900)
      const row = renderRow(locale)
      expect(row.querySelectorAll('[data-status-badge]')).toHaveLength(1)
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(320)
      for (const part of row.querySelectorAll('[data-meta], [data-status-badge]'))
        expect(part.getBoundingClientRect().right).toBeLessThanOrEqual(320 + 0.5)
    })

  it('the cover slot is 4:3 at the card width, rule to rule', async () => {
    await page.viewport(390, 900)
    const row = renderRow('en')
    const slot = row.querySelector('[data-slot]')!.getBoundingClientRect()
    expect(slot.width / slot.height).toBeCloseTo(4 / 3, 1)
    expect(slot.width).toBeCloseTo(row.getBoundingClientRect().width - 1, 0)
  })

  it('the whole card is one target: a press on the cover or the line lands on the title link', async () => {
    await page.viewport(1440, 900)
    const row = renderRow('en', { ...ROW, title: 'A' })
    const link = row.querySelector('a[data-row-title]')!
    for (const part of [row.querySelector('[data-slot]')!, row.querySelector('[data-meta]')!])
      expect(document.elementFromPoint(...center(part.getBoundingClientRect()))).toBe(link)
  })
})

describe('ListLine layout', () => {
  for (const locale of ['ar', 'en'] as const)
    it(`a wide list puts the figure, the title, the tag and the chevron on one line, in reading order (${locale})`, async () => {
      await page.viewport(1440, 900)
      const row = renderRow(locale, { ...ROW, title: 'Notes on method' }, 'list')
      const figure = row.querySelector('[data-meta]')!.getBoundingClientRect()
      const title = row.querySelector('a[data-row-title]')!.getBoundingClientRect()
      const tag = row.querySelector('[data-status-badge]')!.getBoundingClientRect()
      expect(Math.abs(center(figure)[1] - center(tag)[1])).toBeLessThan(16)
      if (locale === 'en') expect(figure.right).toBeLessThan(title.left)
      else expect(figure.left).toBeGreaterThan(title.right)
    })

  for (const locale of ['ar', 'en'] as const)
    it(`a narrow list stacks the figure, the title and the tag, and nothing spills at 320 (${locale})`, async () => {
      await page.viewport(320, 900)
      const row = renderRow(locale, ROW, 'list')
      const figure = row.querySelector('[data-meta]')!.getBoundingClientRect()
      const title = row.querySelector('a[data-row-title]')!.getBoundingClientRect()
      const tag = row.querySelector('[data-status-badge]')!.getBoundingClientRect()
      expect(figure.bottom).toBeLessThanOrEqual(title.top + 0.5)
      expect(title.bottom).toBeLessThanOrEqual(tag.top + 0.5)
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(320)
    })

  it('under the pointer a row opens to its cover, as the public rows; a click does not hold it open', async () => {
    await page.viewport(1440, 900)
    const row = renderRow('en', { ...ROW, title: 'A', cover: '/cover.jpg' }, 'list')
    const rest = row.getBoundingClientRect().height
    const cover = row.querySelector<HTMLElement>('.pub-reveal-cover')!
    await userEvent.hover(row)
    await expect.poll(() => row.getBoundingClientRect().height).toBeGreaterThan(rest + 100)
    expect(getComputedStyle(cover).display).toBe('block')
    const link = row.querySelector<HTMLAnchorElement>('a[data-row-title]')!
    link.addEventListener('click', (event) => event.preventDefault())
    await userEvent.click(link)
    expect(document.activeElement).toBe(link)
    await userEvent.unhover(row)
    await expect.poll(() => row.getBoundingClientRect().height).toBeCloseTo(rest, 0)
    expect(getComputedStyle(cover).display).toBe('none')
  })

  it('the whole row is one target, at least 44px tall', async () => {
    await page.viewport(1440, 900)
    const row = renderRow('en', { ...ROW, title: 'A' }, 'list')
    expect(row.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)
    const tag = row.querySelector('[data-status-badge]')!.getBoundingClientRect()
    expect(document.elementFromPoint(...center(tag))).toBe(row.querySelector('a[data-row-title]'))
  })
})
