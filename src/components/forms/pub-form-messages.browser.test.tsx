import { cleanup, screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'

import '../arc/foundation.css'
import '../../app/(frontend)/styles.css'
import './payload-form.css'
import '../../app/(frontend)/public-theme.css'
import { PayloadForm } from '@/components/forms/payload-form'
import type { Form } from '@/payload-types'

import { renderWithIntl } from '../../../testing/intl.test-utils'
import { mockNetwork } from '../../../testing/msw-browser.test-utils'

mockNetwork(http.get('/api/users/me', () => HttpResponse.json({ user: null })))

beforeEach(() => page.viewport(1280, 800))
afterEach(cleanup)

const name = { blockType: 'text', name: 'name', label: 'Name', required: true }
const email = { blockType: 'email', name: 'email', label: 'Email', required: true }
const reason = { blockType: 'text', name: 'reason', label: 'Why this course?' }
const message = (id: string) => ({ blockType: 'message', id })

const formOf = (fields: unknown[]) => ({ id: 9, title: 'Probe', fields }) as never as Form

const prose = (children: ReactNode) => <div className="article-prose">{children}</div>

const notes = {
  intro: prose(
    <>
      <p>
        <strong>Read this</strong> first, then <em>answer</em> and{' '}
        <a href="https://example.com/">write</a>.
      </p>
      <p>Second paragraph.</p>
    </>,
  ),
  section: prose(
    <>
      <h1>One</h1>
      <h2>Two</h2>
      <h3>Three</h3>
      <h4>Four</h4>
      <p>After the headings.</p>
    </>,
  ),
}

const course = {
  initialCourse: 11,
  selectable: false,
  courses: [{ id: 11, title: 'Writing', questions: [], contribution: null }],
}

const frame = (children: ReactNode, attributes: { lang?: string; dir?: string } = {}) => (
  <div data-site-frame="" {...attributes}>
    {children}
  </div>
)

const draw = (
  fields: unknown[],
  { application = false, lang }: { application?: boolean; lang?: string } = {},
  wrap: (form: ReactNode) => ReactNode = (form) => frame(form),
) =>
  renderWithIntl(
    wrap(
      <div className="pub-form">
        <PayloadForm
          confirmation={null}
          form={formOf(fields)}
          application={application ? (course as never) : undefined}
          lang={lang}
          notes={notes}
        />
      </div>,
    ),
  )

const style = (element: Element) => getComputedStyle(element)
const intro = message('intro')
const section = message('section')

describe('the public form messages', () => {
  it.each([
    ['a standard form', false],
    ['an application form', true],
  ])('puts an opening message before Name and Email on %s', async (_, application) => {
    const { container } = draw([intro, name, email, reason, section], { application })
    await screen.findByRole('textbox', { name: /Name/ })

    const first = container.querySelector('.payload-form-questions')!.firstElementChild!
    expect(first).toHaveClass('payload-form-note')
    expect(first).toHaveAttribute('data-intro')
    expect(
      first.compareDocumentPosition(screen.getByRole('textbox', { name: /Name/ })) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(style(first).borderTopWidth).toBe('0px')

    const p = first.querySelector('p')!
    expect(style(p).fontWeight).toBe('400')
    expect(style(p).fontSize).toBe('17px')
    expect(style(p).fontFamily).not.toMatch(/Playfair|Amiri/i)
    expect(style(first.querySelector('strong')!).fontWeight).toBe('500')
    expect(style(first.querySelector('em')!).fontStyle).toBe('italic')
    expect(style(first.querySelector('a')!).fontWeight).toBe('500')
    expect(style(first.querySelector('a')!).textDecorationLine).toBe('underline')
  })

  it('draws a message after a question as a dashed section break with sans headings', async () => {
    const { container } = draw([intro, name, email, reason, section])
    await screen.findByRole('textbox', { name: /Name/ })

    const notesIn = container.querySelectorAll('.payload-form-note')
    const later = notesIn[1]!
    expect(later).not.toHaveAttribute('data-intro')
    expect(style(later).borderTopStyle).toBe('dashed')
    expect(style(later).borderTopWidth).toBe('1px')

    const heading = (tag: string) => style(later.querySelector(tag)!)
    for (const tag of ['h1', 'h2', 'h3', 'h4']) {
      expect(heading(tag).fontFamily).not.toMatch(/Playfair|Amiri/i)
      expect(heading(tag).fontWeight).toBe('500')
    }
    expect(heading('h1').fontSize).toBe('24px')
    expect(heading('h2').fontSize).toBe('24px')
    expect(heading('h3').fontSize).toBe('20px')
    expect(heading('h4').fontSize).toBe('18px')
  })

  it('reads Arabic text a step larger, in sans headings', async () => {
    const { container } = draw([intro, name, email, reason, section], { lang: 'ar' })
    await screen.findByRole('textbox', { name: /Name/ })

    const [first, later] = container.querySelectorAll('.payload-form-note') as NodeListOf<Element>
    expect(style(first!.querySelector('p')!).fontSize).toBe('18px')
    expect(parseFloat(style(first!.querySelector('p')!).lineHeight)).toBeCloseTo(18 * 1.7, 0)
    expect(style(later!.querySelector('h3')!).fontFamily).not.toMatch(/Playfair|Amiri/i)
    expect(style(later!.querySelector('h3')!).fontWeight).toBe('500')
  })

  it('keeps an English form at its own size inside an Arabic right-to-left page', async () => {
    const { container } = draw([intro, name, email, reason, section], { lang: 'en' }, (form) =>
      frame(form, { lang: 'ar', dir: 'rtl' }),
    )
    await screen.findByRole('textbox', { name: /Name/ })

    expect(container.querySelector('form')).toHaveAttribute('dir', 'ltr')
    const p = container.querySelector('.payload-form-note p')!
    expect(style(p).fontSize).toBe('17px')
    expect(style(p).lineHeight).toBe('25.5px')
  })

  it('leaves a form outside .pub-form with the note look it had', async () => {
    const { container } = renderWithIntl(
      frame(<PayloadForm confirmation={null} form={formOf([reason, section])} notes={notes} />),
    )
    await waitFor(() => expect(container.querySelector('.payload-form-note h2')).not.toBeNull())

    const note = container.querySelector('.payload-form-note')!
    expect(style(note.querySelector('h2')!).fontSize).not.toBe('24px')
    expect(style(note.querySelector('p')!).fontSize).not.toBe('17px')
  })
})
