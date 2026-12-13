import { cleanup, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'

import '../arc/foundation.css'
import '../../app/(frontend)/styles.css'
import '../../app/(frontend)/public-theme.css'
import { ApplyShell } from '@/components/forms/apply-shell'

import { IntlProvider } from '../../../testing/intl.test-utils'
import { renderWithNavigation } from '../../../testing/navigation.test-utils'

beforeEach(() => page.viewport(1280, 800))
afterEach(cleanup)

const shell = (form: ReactNode, open = true, description?: unknown, fields?: unknown) =>
  renderWithNavigation(
    <IntlProvider>
      <ApplyShell
        about={{
          title: 'Reading Arendt',
          href: '/study/reading-arendt',
          back: 'Back to Reading Arendt',
        }}
        description={description as never}
        fields={fields as never}
        crumbs={[
          { label: 'Courses', href: '/study' },
          { label: 'Thematic courses', href: '/study?type=thematic' },
          { label: 'Reading Arendt', href: '/study/reading-arendt' },
        ]}
        notes={<p>Write to admissions for a scholarship.</p>}
        open={open}
        questions={12}
        status={open ? 'Applications are open until 15 January 2027.' : 'Applications are closed.'}
        title="Apply to Reading Arendt"
      >
        {form}
      </ApplyShell>
    </IntlProvider>,
    { url: '/en/study/reading-arendt/apply' },
  )

const lexical = (...paragraphs: string[]) => ({
  root: {
    type: 'root',
    version: 1,
    direction: 'ltr',
    format: '',
    indent: 0,
    children: paragraphs.map((text) => ({
      type: 'paragraph',
      version: 1,
      direction: 'ltr',
      format: '',
      indent: 0,
      children: text
        ? [{ type: 'text', version: 1, text, format: 0, mode: 'normal', style: '', detail: 0 }]
        : [],
    })),
  },
})

const heading = (tag: 'h2' | 'h3' | 'h4', text: string) => ({
  type: 'heading',
  tag,
  version: 1,
  direction: 'ltr',
  format: '',
  indent: 0,
  children: [{ type: 'text', version: 1, text, format: 0, mode: 'normal', style: '', detail: 0 }],
})
const message = (id: string, ...children: object[]) => ({
  blockType: 'message',
  id,
  message: { root: { ...lexical().root, children } },
})

describe('an application page', () => {
  it("lists every heading of the form's messages under On this page, linked to it", () => {
    const fields = [
      message(
        'intro',
        heading('h2', 'About you'),
        lexical('Tell us who you are.').root.children[0]!,
      ),
      { blockType: 'text', name: 'name', label: 'Name' },
      message('writing', heading('h3', 'Your writing'), heading('h4', 'A sample')),
    ]
    shell(
      <form aria-label="Application">
        <div className="payload-form-note">
          <h2>About you</h2>
          <p>Tell us who you are.</p>
        </div>
        <div className="payload-form-note">
          <h3>Your writing</h3>
          <h4>A sample</h4>
        </div>
      </form>,
      true,
      undefined,
      fields,
    )

    const toc = screen.getByRole('navigation', { name: 'On this page' })
    const links = within(toc).getAllByRole('link')
    expect(links.map((a) => a.textContent)).toEqual(['About you', 'Your writing', 'A sample'])
    for (const link of links) {
      const target = document.getElementById(link.getAttribute('href')!.slice(1))
      expect(target?.textContent).toBe(link.textContent)
    }
  })

  it('has no On this page when the messages have no headings', () => {
    shell(<form aria-label="Application" />, true, undefined, [
      message('intro', lexical('Tell us who you are.').root.children[0]!),
    ])
    expect(screen.queryByRole('navigation', { name: 'On this page' })).toBeNull()
  })

  it("shows the form's description under the title, at the lead's size", () => {
    const { container } = shell(
      <form aria-label="Application" />,
      true,
      lexical('Write in English.', 'All Englishes are welcome.'),
    )
    const lead = container.querySelector('.pub-course-band .pub-course-lead')!
    const [first, second] = lead.querySelectorAll('p')

    expect(lead).toHaveTextContent('Write in English.All Englishes are welcome.')
    expect(getComputedStyle(first!).fontSize).toBe(getComputedStyle(lead).fontSize)
    expect(second!.getBoundingClientRect().top).toBeGreaterThan(
      first!.getBoundingClientRect().bottom,
    )
  })

  it('leaves out an empty description', () => {
    const { container } = shell(<form aria-label="Application" />, true, lexical(''))
    expect(container.querySelector('.pub-course-lead')).toBeNull()
  })

  it('reads as a child of its course: trail, title, status and a sticky rail', () => {
    const { container } = shell(<form aria-label="Application" />)

    expect(screen.getByRole('navigation', { name: 'Breadcrumb' }).textContent).toBe(
      'Courses/Thematic courses/Reading Arendt/Apply',
    )
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Apply to Reading Arendt')
    const status = container.querySelector('.pub-course-band .pub-course-status')
    expect(status).toHaveAttribute('data-open')
    expect(status).toHaveTextContent('Applications are open until 15 January 2027.')

    const rail = screen.getByRole('complementary', { name: 'This application' })
    expect(getComputedStyle(rail.firstElementChild!).position).toBe('sticky')
    expect(rail).toHaveTextContent('12 questions')
    expect(rail).toHaveTextContent('Write to admissions for a scholarship.')
    expect(rail).toHaveTextContent('Your answers are kept on this device')
    expect(within(rail).getByRole('link', { name: 'Reading Arendt' })).toHaveAttribute(
      'href',
      '/en/study/reading-arendt',
    )
    expect(container.querySelector('.pub-form form')).not.toBeNull()
  })

  it('says applications are closed, with no draft note', () => {
    const { container } = shell(<form aria-label="Application" />, false)
    expect(container.querySelector('.pub-course-band .pub-course-status')).not.toHaveAttribute(
      'data-open',
    )
    expect(screen.getByRole('complementary')).not.toHaveTextContent('kept on this device')
  })

  it('leaves the sent message alone on screen, the title only for screen readers', () => {
    const { container } = shell(
      <section aria-labelledby="sent" className="payload-form-sent" role="status">
        <h2 id="sent">Application sent</h2>
      </section>,
    )

    const title = screen.getByRole('heading', { level: 1 })
    expect(title).toHaveTextContent('Apply to Reading Arendt')
    expect(container.querySelector('.pub-course-band')!.getBoundingClientRect().width).toBe(1)
    expect(screen.queryByRole('navigation', { name: 'Breadcrumb' })).toBeNull()
    expect(screen.queryByRole('complementary')).toBeNull()
    expect(screen.getByRole('heading', { name: 'Application sent' })).toBeVisible()
  })
})
