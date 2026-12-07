import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { IntlProvider } from '../../../testing/intl.test-utils'
import { PeopleWheel, type WheelPerson } from './people-wheel'

const course = (n: number) => ({
  key: `course-${n}`,
  title: `Course ${n}`,
  sub: `Fall 203${n}`,
  href: `/study/course-${n}`,
})

const PEOPLE: WheelPerson[] = [
  {
    id: 1,
    slug: 'nadia-hassan',
    name: 'Nadia Hassan',
    eyebrow: 'Fellow',
    lines: [1, 2, 3, 4, 5, 6].map(course),
    bio: 'Nadia teaches walking as a way of reading a city.',
  },
  {
    id: 2,
    slug: 'karim-adel',
    name: 'Karim Adel',
    eyebrow: 'Fellow',
    lines: [course(1)],
    bio: 'Karim writes about sound.',
  },
  {
    id: 3,
    slug: 'ahmed-fouad',
    name: 'أحمد فؤاد',
    eyebrow: 'Fellow',
    lines: [],
    bio: '',
  },
]

const wheel = (locale: 'en' | 'ar' = 'en') =>
  render(
    <IntlProvider locale={locale}>
      <PeopleWheel namespace="Fellows" people={PEOPLE} />
    </IntlProvider>,
  )

const position = () => screen.getByText(/ \/ /).textContent
const dossierName = () => screen.getByRole('heading', { level: 2 }).textContent

describe('PeopleWheel', () => {
  it("shows the active person's eyebrow, name, first lines, bio and profile link", () => {
    wheel()
    expect(screen.getByText('Fellow')).toBeInTheDocument()
    expect(dossierName()).toBe('Nadia Hassan')
    expect(screen.getByRole('link', { name: 'Course 1' })).toHaveAttribute(
      'href',
      '/en/study/course-1',
    )
    expect(screen.getByRole('link', { name: 'Course 4' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Course 5' })).toBeNull()
    expect(screen.getByText(/walking as a way of reading/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Full profile' })).toHaveAttribute(
      'href',
      '/en/people/nadia-hassan',
    )
  })

  it('links the lines past four to the profile as "+ n more"', () => {
    wheel()
    expect(screen.getByRole('link', { name: '+2 more' })).toHaveAttribute(
      'href',
      '/en/people/nadia-hassan',
    )
    fireEvent.click(screen.getByRole('button', { name: 'Next person' }))
    expect(screen.queryByRole('link', { name: /more$/ })).toBeNull()
  })

  it('steps to the next and previous person, wrapping at both ends, and moves the position', () => {
    wheel()
    expect(position()).toBe('001 / 003')
    fireEvent.click(screen.getByRole('button', { name: 'Next person' }))
    expect(dossierName()).toBe('Karim Adel')
    expect(position()).toBe('002 / 003')
    fireEvent.click(screen.getByRole('button', { name: 'Previous person' }))
    fireEvent.click(screen.getByRole('button', { name: 'Previous person' }))
    expect(dossierName()).toBe('أحمد فؤاد')
    expect(position()).toBe('003 / 003')
    fireEvent.click(screen.getByRole('button', { name: 'Next person' }))
    expect(dossierName()).toBe('Nadia Hassan')
  })

  it('jumps straight to a person picked by name, ignoring case', () => {
    wheel()
    const field = screen.getByRole('combobox', { name: 'Jump to a person' })
    fireEvent.change(field, { target: { value: 'karim' } })
    const list = screen.getByRole('listbox', { name: 'Jump to a person options' })
    fireEvent.click(within(list).getByRole('option', { name: 'Karim Adel' }))
    expect(dossierName()).toBe('Karim Adel')
    expect(field).toHaveValue('')
  })

  it('finds an Arabic name typed without its hamza, with the keyboard', () => {
    wheel()
    const field = screen.getByRole('combobox', { name: 'Jump to a person' })
    fireEvent.change(field, { target: { value: 'احمد' } })
    fireEvent.keyDown(field, { key: 'ArrowDown' })
    fireEvent.keyDown(field, { key: 'Enter' })
    expect(dossierName()).toBe('أحمد فؤاد')
  })

  it('writes the position in Arabic-Indic digits on Arabic pages', () => {
    wheel('ar')
    expect(position()).toBe('٠٠١ / ٠٠٣')
    expect(screen.getByRole('link', { name: '+٢ أخرى' })).toBeInTheDocument()
  })
})
