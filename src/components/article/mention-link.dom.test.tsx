import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import type { ReactElement } from 'react'
import { afterEach, describe, expect, it } from 'vitest'

import type { MentionPreview } from '@/lib/mentions'

import { MentionLink } from './mention-link'

afterEach(cleanup)

const draw = (ui: ReactElement) =>
  render(<NextIntlClientProvider locale="en">{ui}</NextIntlClientProvider>)

const preview = (over: Partial<MentionPreview>) => ({
  kind: 'person' as MentionPreview['kind'],
  title: 'Mona Hatoum',
  meta: null,
  text: null,
  image: null,
  ...over,
})

const open = (p: MentionPreview, kindLabel = 'Person') => {
  draw(<MentionLink href="/x" kindLabel={kindLabel} label="the mention" preview={p} />)
  document.addEventListener('click', (event) => event.preventDefault(), { once: true })
  act(() => {
    fireEvent.click(screen.getByRole('link', { name: 'the mention' }))
  })
  return screen.getByRole('tooltip')
}

describe('MentionLink', () => {
  it('keeps the mention a plain link until it opens', () => {
    draw(<MentionLink href="/people/mona" kindLabel="Person" label="Mona" preview={preview({})} />)
    expect(screen.getByRole('link', { name: 'Mona' })).toHaveAttribute('href', '/en/people/mona')
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  })

  it('previews a person with their photo, kind, name and bio', () => {
    const card = open(preview({ image: '/media/mona.jpg', text: 'An artist from Beirut.' }))
    expect(card.querySelector('img')).toHaveAttribute('src', expect.stringContaining('mona.jpg'))
    expect(card).toHaveTextContent('Person')
    expect(card).toHaveTextContent('Mona Hatoum')
    expect(card).toHaveTextContent('An artist from Beirut.')
  })

  it('shows initials when a person has no photo', () => {
    const card = open(preview({}))
    expect(card.querySelector('img')).toBeNull()
    expect(card).toHaveTextContent('MH')
  })

  it('previews a document with its cover, kind, title, meta and excerpt', () => {
    const card = open(
      preview({
        kind: 'course',
        title: 'Reading the city',
        meta: 'Mona Hatoum',
        text: 'Ten weeks of walks.',
        image: '/media/city.jpg',
      }),
      'Course',
    )
    expect(card.querySelector('img')).toHaveAttribute('src', expect.stringContaining('city.jpg'))
    expect(card.querySelector('.rounded-md')).toBeNull()
    expect(card.textContent).toBe('CourseReading the cityMona HatoumTen weeks of walks.')
  })

  it('leaves out the cover, meta and excerpt a document does not have', () => {
    const card = open(preview({ kind: 'article', title: 'On walking' }), 'Article')
    expect(card.querySelector('img')).toBeNull()
    expect(card.querySelector('p')).toBeNull()
    expect(card.textContent).toBe('ArticleOn walking')
  })
})
