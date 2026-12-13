import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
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
import { mockNetwork, nextImages } from '../../../testing/msw-browser.test-utils'

mockNetwork(
  http.get('/api/users/me', () => HttpResponse.json({ user: null })),
  nextImages(),
)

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

const sources = {
  blockType: 'checkboxGroup',
  name: 'sources',
  label: 'How did you hear of us?',
  required: true,
  options: [
    { label: 'A friend', value: 'friend' },
    { label: 'Instagram', value: 'instagram' },
  ],
}
const phone = { blockType: 'phone', name: 'phone', label: 'Phone' }
const topic = {
  blockType: 'select',
  name: 'topic',
  label: 'Topic',
  options: [{ label: 'Applying', value: 'applying' }],
}

const arabicPage = (form: ReactNode) =>
  frame(<div style={{ padding: 24 }}>{form}</div>, { lang: 'ar', dir: 'rtl' })
const edge = (element: Element) => style(element).borderTopColor
const readsRightToLeft = (element: Element) => {
  const words = [...element.querySelectorAll('*'), element]
    .flatMap((node) => [...node.childNodes])
    .filter((node) => node.nodeType === Node.TEXT_NODE && node.textContent!.trim())
    .filter((node) => node.parentElement!.getBoundingClientRect().width > 1)
  const box = (node: Node, at: 'first' | 'last') => {
    const range = document.createRange()
    const text = node.textContent!.trimEnd()
    const start = at === 'first' ? text.length - text.trimStart().length : text.length - 1
    range.setStart(node, start)
    range.setEnd(node, start + 1)
    return range.getBoundingClientRect()
  }
  return box(words[0]!, 'first').right > box(words.at(-1)!, 'last').right
}

describe('the public form on a phone', () => {
  beforeEach(() => page.viewport(390, 844))
  afterEach(() => {
    document.documentElement.removeAttribute('dir')
    document.documentElement.style.scrollBehavior = ''
  })

  it('keeps an English form inside an Arabic page on its own start edge, with no sideways scroll', async () => {
    document.documentElement.dir = 'rtl'
    renderWithIntl(
      arabicPage(
        <div className="pub-form">
          <PayloadForm confirmation={null} form={formOf([name, email, phone, sources])} lang="en" />
        </div>,
      ),
      { locale: 'ar' },
    )
    await screen.findByRole('checkbox', { name: 'A friend' })

    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth)
    const start = (label: RegExp) =>
      screen.getByText(label, { selector: 'label' }).getBoundingClientRect().left
    expect(start(/^Phone/)).toBe(start(/^Name/))
  })

  it('shows focus and a missing answer on the field edge', async () => {
    draw([name, email, reason])
    const field = await screen.findByRole('textbox', { name: /Name/ })
    const rest = edge(field)

    field.focus()
    await waitFor(() => expect(edge(field)).not.toBe(rest))
    const focused = edge(field)

    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(field).toHaveAttribute('aria-invalid', 'true'))
    screen.getByRole('textbox', { name: /Why/ }).focus()
    await waitFor(() => expect(edge(field)).not.toBe(focused))
    expect(edge(field)).not.toBe(rest)
  })

  it('reads an Arabic error message right to left in an English form', async () => {
    renderWithIntl(
      arabicPage(
        <div className="pub-form">
          <PayloadForm confirmation={null} form={formOf([name, email])} lang="en" />
        </div>,
      ),
      { locale: 'ar' },
    )
    const field = await screen.findByRole('textbox', { name: /Name/ })
    fireEvent.click(screen.getByRole('button', { name: /إرسال/ }))

    await waitFor(() => expect(field).toHaveAttribute('aria-invalid', 'true'))
    await waitFor(() =>
      expect(readsRightToLeft(document.getElementById(`${field.id}-error`)!)).toBe(true),
    )
    expect(readsRightToLeft(field.closest('form')!.querySelector('.payload-form-status')!)).toBe(
      true,
    )
  })

  it('brings the first missing answer into view after a send that falls short', async () => {
    await page.viewport(390, 500)
    document.documentElement.style.scrollBehavior = 'smooth'
    const long = Array.from({ length: 12 }, (_, i) => ({
      ...reason,
      name: `reason_${i}`,
      required: true,
    }))
    draw([name, email, ...long])
    const field = await screen.findByRole('textbox', { name: /Name/ })
    const send = screen.getByRole('button', { name: 'Send' })
    send.scrollIntoView({ behavior: 'instant' })
    expect(field.getBoundingClientRect().bottom).toBeLessThan(0)

    fireEvent.click(send)

    await waitFor(() => expect(field).toHaveFocus())
    await waitFor(() => {
      const { top, bottom } = field.getBoundingClientRect()
      expect(top).toBeGreaterThanOrEqual(0)
      expect(bottom).toBeLessThanOrEqual(window.innerHeight)
    })
  })

  it('gives the select the height and text size of a text field', async () => {
    const { container } = draw([name, email, topic])
    const field = await screen.findByRole('textbox', { name: /Name/ })
    const select = container.querySelector('button[role="combobox"]')!

    expect(select.getBoundingClientRect().height).toBe(field.getBoundingClientRect().height)
    expect(style(select).fontSize).toBe('16px')
    expect(style(field).fontSize).toBe('16px')
  })

  it('lets the browser fill the name and the email', async () => {
    draw([name, email])

    expect(await screen.findByRole('textbox', { name: /Name/ })).toHaveAttribute(
      'autocomplete',
      'name',
    )
    expect(screen.getByRole('textbox', { name: /Email/ })).toHaveAttribute('autocomplete', 'email')
  })

  it('puts a chosen course name under its cover, not on it', async () => {
    renderWithIntl(
      frame(
        <div className="pub-form">
          <PayloadForm
            confirmation={null}
            form={formOf([name, email])}
            application={
              {
                initialCourse: 11,
                selectable: false,
                courses: [
                  {
                    id: 11,
                    title: 'Writing',
                    cover: { src: '/cover.jpg', width: 1200, height: 800 },
                    questions: [reason],
                    contribution: null,
                  },
                ],
              } as never
            }
          />
        </div>,
      ),
    )
    const title = await screen.findByRole('heading', { name: 'Writing' })
    const cover = title.closest('section')!.querySelector('img')!

    expect(title.getBoundingClientRect().top).toBeGreaterThanOrEqual(
      cover.getBoundingClientRect().bottom,
    )
  })
})

describe('the public phone question', () => {
  const lexical = (text: string) => ({
    root: {
      type: 'root',
      version: 1,
      direction: 'ltr',
      format: '',
      indent: 0,
      children: [
        {
          type: 'paragraph',
          version: 1,
          direction: 'ltr',
          format: '',
          indent: 0,
          children: [
            { type: 'text', version: 1, text, format: 0, mode: 'normal', style: '', detail: 0 },
          ],
        },
      ],
    },
  })

  it('reads like the text questions: description above, square corners, 16px type', async () => {
    draw([
      { ...reason, description: lexical('Why you chose us.') },
      { ...phone, description: lexical('We reach you on WhatsApp.') },
    ])
    const text = await screen.findByRole('textbox', { name: /Why this course/ })
    const number = screen.getByRole('textbox', { name: /^Phone/ })
    const country = screen.getByRole('button', { name: /^Country/ })
    const hint = screen.getByText('We reach you on WhatsApp.')
    const top = (element: Element) => element.getBoundingClientRect().top

    expect(top(hint)).toBeLessThan(top(number))
    expect(top(hint)).toBeGreaterThan(top(screen.getByText(/^Phone/, { selector: 'label' })))
    expect(number.getAttribute('aria-describedby')).toContain(hint.closest('[id]')!.id)
    expect(style(country).fontSize).toBe(style(text).fontSize)
    expect(style(number.previousElementSibling!).fontSize).toBe(style(number).fontSize)
    expect(style(country.closest('[class*="shape"]')!).borderRadius).toBe(style(text).borderRadius)

    fireEvent.click(country)
    await waitFor(() => expect(country).toHaveAttribute('aria-expanded', 'true'))
    expect(
      parseFloat(style(country.closest('[class*="shape"]')!).borderRadius),
    ).toBeLessThanOrEqual(2)
  })
})
