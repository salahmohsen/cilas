import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'

import '../../components/arc/foundation.css'
import '../../app/(frontend)/skin.css'
import '../theme/tokens.css'
import type { Article, Course, Session } from '@/payload-types'

import { IntlProvider } from '../../../testing/intl.test-utils'
import { BodyClamp } from './body-clamp'
import { ReviewedRows } from './reviewed-rows'
import { CourseBody } from '@/app/(frontend)/[locale]/(site)/study/[slug]/CourseBody'
import { ReviewHistory } from './review-history'

afterEach(cleanup)

const tall = (
  <div style={{ blockSize: 900 }} data-tall>
    A long body
  </div>
)

const course = {
  id: 1,
  title: 'A course',
  description: null,
  fellows: [],
  updatedAt: '2036-01-01T00:00:00.000Z',
  createdAt: '2036-01-01T00:00:00.000Z',
} as unknown as Course

describe('DocumentBody', () => {
  it('clamps at 320 px, Show more expands, and aria-expanded follows', async () => {
    const view = render(
      <BodyClamp showMore="Show more" showLess="Show less">
        {tall}
      </BodyClamp>,
    )
    const clamp =
      view.container.querySelector<HTMLElement>('[data-tall]')!.parentElement!.parentElement!
    await expect.poll(() => clamp.getBoundingClientRect().height).toBe(320)
    const button = view.getByRole('button', { name: 'Show more' })
    expect(button).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(button)
    const open = view.getByRole('button', { name: 'Show less' })
    expect(open).toHaveAttribute('aria-expanded', 'true')
    expect(clamp.getBoundingClientRect().height).toBe(900)
  })

  it('a link below the clamp is not focusable until Show more; a visible link stays focusable', async () => {
    const view = render(
      <BodyClamp showMore="Show more" showLess="Show less">
        <a href="#top" data-visible>
          Near the top
        </a>
        <div style={{ blockSize: 900 }} />
        <a href="#end" data-hidden>
          Far below
        </a>
      </BodyClamp>,
    )
    const visible = view.container.querySelector<HTMLElement>('[data-visible]')!
    const hidden = view.container.querySelector<HTMLElement>('[data-hidden]')!
    const button = await view.findByRole('button', { name: 'Show more' })
    await expect.poll(() => hidden.closest('[inert]') !== null).toBe(true)
    hidden.focus()
    expect(document.activeElement).not.toBe(hidden)
    visible.focus()
    expect(document.activeElement).toBe(visible)
    fireEvent.click(button)
    await expect.poll(() => hidden.closest('[inert]') === null).toBe(true)
    hidden.focus()
    expect(document.activeElement).toBe(hidden)
  })

  it('a link that was inert before the clamp stays inert after Show more', async () => {
    const view = render(
      <BodyClamp showMore="Show more" showLess="Show less">
        <div style={{ blockSize: 900 }} />
        <a href="#end" data-off inert>
          Off already
        </a>
        <a href="#end" data-hidden>
          Far below
        </a>
      </BodyClamp>,
    )
    const off = view.container.querySelector<HTMLElement>('[data-off]')!
    const hidden = view.container.querySelector<HTMLElement>('[data-hidden]')!
    const button = await view.findByRole('button', { name: 'Show more' })
    await expect.poll(() => hidden.inert).toBe(true)
    fireEvent.click(button)
    await expect.poll(() => hidden.inert).toBe(false)
    expect(off.inert).toBe(true)
  })

  it('a link that moves across the clip edge with no change of size is found', async () => {
    const view = render(
      <BodyClamp showMore="Show more" showLess="Show less">
        <div style={{ blockSize: 900 }} />
        <a href="#top" data-moves style={{ position: 'relative', insetBlockStart: 0 }}>
          Moves
        </a>
      </BodyClamp>,
    )
    const moves = view.container.querySelector<HTMLElement>('[data-moves]')!
    await expect.poll(() => moves.inert).toBe(true)
    moves.style.insetBlockStart = '-800px'
    await expect.poll(() => moves.inert).toBe(false)
    moves.style.insetBlockStart = '0px'
    await expect.poll(() => moves.inert).toBe(true)
  })

  it('a body shorter than the clamp has no button', async () => {
    const view = render(
      <BodyClamp showMore="Show more" showLess="Show less">
        <p>Short</p>
      </BodyClamp>,
    )
    await new Promise((resolve) => requestAnimationFrame(() => resolve(null)))
    expect(view.queryByRole('button')).toBeNull()
  })

  it('Show more appears when a short body grows past the clamp later', async () => {
    const view = render(
      <BodyClamp showMore="Show more" showLess="Show less">
        <div data-grow style={{ blockSize: 320 }} />
      </BodyClamp>,
    )
    await new Promise((resolve) => requestAnimationFrame(() => resolve(null)))
    expect(view.queryByRole('button')).toBeNull()
    view.container.querySelector<HTMLElement>('[data-grow]')!.style.blockSize = '900px'
    await expect.poll(() => view.queryByRole('button', { name: 'Show more' })).not.toBeNull()
  })

  it('an Arabic value has dir rtl and lang ar', () => {
    const view = render(
      <IntlProvider locale="ar">
        <ReviewedRows
          collection="articles"
          doc={{ meta: { title: 'عنوان البحث' } } as unknown as Article}
        />
      </IntlProvider>,
    )
    const value = view.getByText('عنوان البحث')
    expect(value).toHaveAttribute('dir', 'rtl')
    expect(value).toHaveAttribute('lang', 'ar')
  })

  it('the rows stack to one column at 390 px and sit in two at 1440 px', async () => {
    const doc = { subtitle: 'Sub' } as unknown as Course
    const columns = async (width: number) => {
      await page.viewport(width, 800)
      const view = render(
        <IntlProvider>
          <ReviewedRows collection="courses" doc={doc} />
        </IntlProvider>,
      )
      const item = view.container.querySelector('[data-field]')!
      const count = getComputedStyle(item).gridTemplateColumns.split(' ').length
      view.unmount()
      return count
    }
    expect(await columns(390)).toBe(1)
    expect(await columns(1440)).toBe(2)
  })

  it('a course body has no h1, no Apply link and no page-frame class', () => {
    const view = render(
      <IntlProvider>
        <CourseBody course={course} sessions={[] as Session[]} />
      </IntlProvider>,
    )
    expect(view.container.querySelector('h1')).toBeNull()
    expect(view.queryByRole('link', { name: /apply/i })).toBeNull()
    expect(view.container.querySelector('[class*="page"], [class*="frame"]')).toBeNull()
  })

  it('a closed History opens and shows its rows', async () => {
    await page.viewport(390, 800)
    const view = render(
      <IntlProvider>
        <ReviewHistory
          open={false}
          locale="en"
          rows={[
            {
              at: '2036-03-04T10:00:00.000Z',
              from: 'draft',
              to: 'submitted',
              request: null,
              note: null,
              actorName: 'Mona',
            },
          ]}
        />
      </IntlProvider>,
    )
    expect(view.queryByText(/moved it from/)).not.toBeVisible()
    fireEvent.click(view.getByText('History (1)'))
    expect(view.getByText(/Mona moved it from Draft to Submitted/)).toBeVisible()
  })
})
