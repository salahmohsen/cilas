import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import {
  PersonContributions,
  type ContributionSection,
} from '@/components/person/person-contributions'
import { PERSON_ROWS_SHOWN, PersonRows, type PersonRow } from '@/components/person/person-rows'

const rows = (n: number, prefix: string) =>
  Array.from(
    { length: n },
    (_, i) =>
      ({
        id: `${prefix}-${i}`,
        href: `/en/${prefix}/${i}`,
        title: `${prefix} ${i}`,
        when: '2019',
      }) satisfies PersonRow,
  )

const section = (kind: ContributionSection['kind'], n: number) =>
  ({
    kind,
    id: `person-${kind}`,
    label: kind,
    count: String(n),
    ...(n > PERSON_ROWS_SHOWN ? { showAll: `Show all ${n}` } : {}),
    rows: <PersonRows action="Open" rows={rows(n, kind)} />,
  }) satisfies ContributionSection

const labels = { all: 'All', total: '0', group: 'Work' }
const shown = (container: HTMLElement) =>
  [...container.querySelectorAll('section')].filter((s) => !s.hidden).map((s) => s.id)

describe('a person’s work', () => {
  it('has no tab bar for one kind of work', () => {
    const { container } = render(
      <PersonContributions labels={labels} sections={[section('written', 1)]} />,
    )
    expect(container.querySelector('[role="group"]')).toBeNull()
    expect(shown(container)).toEqual(['person-written'])
  })

  it('keeps every section in the page and shows one kind at a time from its tab', () => {
    const { container } = render(
      <PersonContributions
        labels={labels}
        sections={[section('taught', 3), section('credited', 2)]}
      />,
    )
    expect(shown(container)).toEqual(['person-taught', 'person-credited'])
    fireEvent.click(screen.getByRole('button', { name: /credited/ }))
    expect(shown(container)).toEqual(['person-credited'])
    expect(container.querySelectorAll('a[href^="/en/taught/"]')).toHaveLength(3)
    fireEvent.click(screen.getByRole('button', { name: /All/ }))
    expect(shown(container)).toEqual(['person-taught', 'person-credited'])
  })

  it('shows every kind again when a link points at a hidden section', () => {
    const { container } = render(
      <PersonContributions
        labels={labels}
        sections={[section('taught', 3), section('events', 1)]}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: /taught/ }))
    act(() => {
      window.location.hash = '#person-events'
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    expect(shown(container)).toEqual(['person-taught', 'person-events'])
  })

  it('marks rows past the first twelve and offers the rest', () => {
    const { container } = render(
      <PersonContributions labels={labels} sections={[section('community', 14)]} />,
    )
    expect(container.querySelectorAll('li[data-extra]')).toHaveLength(2)
    const more = screen.getByRole('button', { name: 'Show all 14' })
    fireEvent.click(more)
    expect(container.querySelector('section')!.hasAttribute('data-expanded')).toBe(true)
    expect(screen.queryByRole('button', { name: 'Show all 14' })).toBeNull()
  })
})
