import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { Breadcrumb } from './breadcrumb'

describe('Breadcrumb', () => {
  it('makes only the current crumb the heading, also beside a crumb with no link', () => {
    render(<Breadcrumb currentIsHeading items={[{ label: 'Section' }, { label: 'Page' }]} />)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Page')
  })
})
