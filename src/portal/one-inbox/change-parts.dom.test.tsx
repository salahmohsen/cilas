import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { renderWithIntl } from '../../../testing/intl.test-utils'
import { ChangeParts } from './change-parts'
import type { ChangePart } from '@/lib/thread-parts'

const show = (parts: ChangePart[], locale: 'en' | 'ar' = 'en') =>
  renderWithIntl(<ChangeParts parts={parts} />, { locale })

const seen = (node: Element) =>
  [...node.childNodes]
    .filter((child) => !(child instanceof Element && child.classList.contains('sr-only')))
    .map((child) => child.textContent)
    .join('')
const inserted = (root: ParentNode) => [...root.querySelectorAll('ins')].map(seen)
const deleted = (root: ParentNode) => [...root.querySelectorAll('del')].map(seen)

describe('the view of each change', () => {
  it('a submission shows the start of the text and no link away from the Inbox', () => {
    show([{ op: 'submission', lang: 'en', excerpt: 'CILAS is located in Cairo.' }])
    expect(screen.getByText('CILAS is located in Cairo.')).toHaveAttribute('dir', 'ltr')
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('a text change says where it is and marks the words as text, never as markup', () => {
    const { container } = show([
      {
        op: 'text',
        field: 'body',
        paragraph: 1,
        of: 9,
        lang: 'en',
        segments: [
          { op: 'keep', text: 'A translator ' },
          { op: 'remove', text: 'rarely' },
          { op: 'add', text: '<b>never</b>' },
          { op: 'keep', text: ' works alone.' },
        ],
      },
    ])
    expect(screen.getByText('Paragraph 1 of 9 · English')).toBeInTheDocument()
    expect(deleted(container)).toEqual(['rarely'])
    expect(inserted(container)).toEqual(['<b>never</b>'])
    expect(container.querySelector('b')).toBeNull()
  })

  it('an added Arabic paragraph reads right to left and says that it is new', () => {
    const { container } = show([
      {
        op: 'text',
        field: 'body',
        paragraph: 4,
        lang: 'ar',
        added: true,
        segments: [{ op: 'add', text: 'الخيل في مصر.' }],
      },
    ])
    expect(screen.getByText('New paragraph 4 · Arabic')).toBeInTheDocument()
    const paragraph = container.querySelector('[lang="ar"]')
    expect(paragraph).toHaveAttribute('dir', 'rtl')
    expect(paragraph).toHaveTextContent('الخيل في مصر.')
  })

  it('a title change shows the old title, then the new one', () => {
    const { container } = show([
      { op: 'title', lang: 'en', from: 'Walking in History', to: 'Walking through History' },
    ])
    expect(deleted(container)).toEqual(['Walking in History'])
    expect(inserted(container)).toEqual(['Walking through History'])
    expect(screen.getByText('changed to')).toBeInTheDocument()
  })

  it('a details change names each field and writes its values in words', () => {
    const { container } = show([
      {
        op: 'details',
        rows: [
          { field: 'licence', from: 'CC BY-NC-SA', to: 'CC BY-SA' },
          { field: 'coverCredit', to: 'Photo: Raju' },
        ],
      },
    ])
    expect(screen.getByText('Licence')).toBeInTheDocument()
    expect(screen.getByText('Cover credit')).toBeInTheDocument()
    expect(deleted(container)).toEqual(['CC BY-NC-SA'])
    expect(inserted(container)).toEqual(['CC BY-SA', 'Photo: Raju'])
  })

  it('a cover change shows the old and the new image with their descriptions', () => {
    show([
      {
        op: 'cover',
        from: { src: '/assets/images/cilas-classroom.jpg', alt: 'A classroom' },
        to: { src: '/assets/images/pigeons-tower.jpg', alt: 'A pigeon tower' },
      },
    ])
    expect(screen.getByRole('img', { name: 'A classroom' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'A pigeon tower' })).toBeInTheDocument()
    expect(screen.getByText('Old cover')).toBeInTheDocument()
    expect(screen.getByText('New cover')).toBeInTheDocument()
  })

  it('a first cover says that there was none', () => {
    show([
      {
        op: 'cover',
        from: null,
        to: { src: '/assets/images/pigeons-tower.jpg', alt: 'A pigeon tower' },
      },
    ])
    expect(screen.getByText('No cover')).toBeInTheDocument()
  })

  it('a sessions change says in words what happened to each session', () => {
    show([
      {
        op: 'sessions',
        items: [
          { change: 'kept', title: 'Empire I' },
          { change: 'renamed', title: 'Materialities II', was: 'materialities II' },
          { change: 'added', title: 'The archive' },
          { change: 'removed', title: 'The built environment' },
        ],
      },
    ])
    const [kept, renamed, added, removed] = screen.getAllByRole('listitem')
    expect(kept).toHaveTextContent(/^1Empire I$/)
    expect(renamed).toHaveTextContent('Materialities IIwas: materialities IIrenamed')
    expect(added).toHaveTextContent('added')
    expect(removed).toHaveTextContent('removed')
    expect(within(removed!).getByText('The built environment').closest('del')).not.toBeNull()
  })

  it('a reading list says which entry has new details and which moved', () => {
    show([
      {
        op: 'reading',
        lang: 'en',
        items: [
          { change: 'reordered', title: 'Said' },
          { change: 'edited', title: 'Arendt' },
        ],
      },
    ])
    const [moved, edited] = screen.getAllByRole('listitem')
    expect(moved).toHaveTextContent('moved')
    expect(edited).toHaveTextContent('details changed')
  })

  it('a first list of sessions marks none of them as a change', () => {
    show([
      {
        op: 'sessions',
        allNew: true,
        items: [
          { change: 'added', title: 'First' },
          { change: 'added', title: 'Second' },
        ],
      },
    ])
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      '1First',
      '2Second',
    ])
  })

  it('a fellows change says who becomes a fellow on approval', () => {
    show([{ op: 'people', role: 'fellows', added: ['Mostafa Taha'], removed: [], kept: ['Lies'] }])
    expect(screen.getByText('Fellows')).toBeInTheDocument()
    const [kept, added] = screen.getAllByRole('listitem')
    expect(kept).not.toHaveTextContent('becomes a fellow')
    expect(added).toHaveTextContent('Mostafa Taha')
    expect(added).toHaveTextContent('becomes a fellow on approval')
  })

  it('a reading order change says from which place each article moved', () => {
    show([
      {
        op: 'order',
        items: [
          { title: 'Foreword', from: 1, to: 1 },
          { title: 'On Ignorance', from: 5, to: 2 },
          { title: 'A new essay', from: null, to: 3 },
        ],
      },
    ])
    const [same, moved, fresh] = screen.getAllByRole('listitem')
    expect(same).toHaveTextContent(/^1Foreword$/)
    expect(moved).toHaveTextContent('moved from 5 to 2')
    expect(fresh).toHaveTextContent('added')
  })

  it("a removal request shows the owner's reason and what each decision does", () => {
    show([{ op: 'removal', reason: 'I want to publish a new version later.' }])
    expect(screen.getByText('I want to publish a new version later.')).toBeInTheDocument()
    expect(screen.getByText(/Remove takes it off the site/)).toBeInTheDocument()
  })

  it('keeps changed paragraphs that follow each other in one box', () => {
    const paragraph = (n: number) =>
      ({
        op: 'text',
        field: 'body',
        paragraph: n,
        lang: 'en',
        segments: [{ op: 'add', text: `Paragraph ${n}.` }],
      }) satisfies ChangePart
    const { container } = show([
      paragraph(1),
      paragraph(2),
      { op: 'removal', reason: 'Why' },
      paragraph(3),
    ])
    const boxes = new Set(
      [...container.querySelectorAll('ins')].map((node) => node.closest('div')!.parentElement),
    )
    expect(boxes.size).toBe(2)
  })

  it('writes its words in Arabic on an Arabic page', () => {
    show([{ op: 'title', lang: 'en', from: 'Old', to: 'New' }], 'ar')
    expect(screen.getByText('العنوان')).toBeInTheDocument()
  })
})

describe('the words for a screen reader', () => {
  it('an added and a removed run each say where they start and end, in every language', () => {
    const parts: ChangePart[] = [
      {
        op: 'text',
        field: 'body',
        paragraph: 1,
        lang: 'en',
        segments: [
          { op: 'remove', text: 'rarely' },
          { op: 'add', text: 'never' },
        ],
      },
    ]
    const { container, unmount } = show(parts)
    const words = (tag: string) => container.querySelector(tag)!.textContent
    expect(words('del')).toBe('Removed: rarely End of removed text. ')
    expect(words('ins')).toBe('Added: never End of added text. ')
    unmount()
    const arabic = show(parts, 'ar')
    expect(arabic.container.querySelector('ins')!.textContent).toMatch(/^مُضاف: never .+ $/)
    expect(arabic.container.querySelector('del')!.textContent).toMatch(/^محذوف: rarely .+ $/)
  })

  it('a title change says it as well, so the old and new words do not join', () => {
    const { container } = show([{ op: 'title', lang: 'en', from: 'Old', to: 'New' }])
    expect(container.querySelector('del')).toHaveTextContent('Removed: Old')
    expect(container.querySelector('ins')).toHaveTextContent('Added: New')
  })
})
