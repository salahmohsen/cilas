import { cleanup, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { renderWithIntl } from '../../../testing/intl.test-utils'
import { ReviewBanner } from './review-banner'

afterEach(cleanup)

describe('ReviewBanner', () => {
  it('shows two badges for a live item with edits in review and the latest note', () => {
    renderWithIntl(
      <ReviewBanner statusKey="published_edits" viewer="owner" latestNote="Please fix the intro" />,
    )
    const badges = document.querySelectorAll('[data-status-badge]')
    expect([...badges].map((badge) => badge.textContent)).toEqual(['Published', 'Edits in review'])
    expect(screen.getByText('With an admin. The live version does not change.')).toBeInTheDocument()
    expect(screen.getByText('Please fix the intro')).toHaveAttribute('dir', 'auto')
  })

  it('has no note block when there is no note', () => {
    renderWithIntl(<ReviewBanner statusKey="draft" viewer="owner" latestNote={null} />)
    expect(screen.queryByText('Latest note')).not.toBeInTheDocument()
    expect(document.querySelectorAll('[data-status-badge]')).toHaveLength(1)
  })

  it('an admin sees the admin line, and no line when nothing waits on them', () => {
    const view = renderWithIntl(
      <ReviewBanner statusKey="submitted" viewer="admin" latestNote={null} />,
    )
    expect(
      screen.getByText('Approve and publish, ask for changes, or decline.'),
    ).toBeInTheDocument()
    view.unmount()
    renderWithIntl(<ReviewBanner statusKey="published" viewer="admin" latestNote={null} />)
    expect(document.querySelector('[data-next-action]')).toBeNull()
  })

  it('is a region named Review status that holds the moves it is given', () => {
    renderWithIntl(
      <ReviewBanner
        statusKey="published"
        viewer="owner"
        latestNote={null}
        actions={<button type="button">Request removal</button>}
      />,
    )
    const band = screen.getByRole('region', { name: 'Review status' })
    expect(band).toContainElement(screen.getByRole('button', { name: 'Request removal' }))
  })

  it('does not send the reader to a note that is not there', () => {
    renderWithIntl(<ReviewBanner statusKey="changes_requested" viewer="owner" latestNote={null} />)
    expect(screen.getByText('Edit, submit again.')).toBeInTheDocument()
    expect(screen.queryByText(/note/i)).not.toBeInTheDocument()
  })

  it('sends the reader to the note when there is one', () => {
    renderWithIntl(
      <ReviewBanner statusKey="changes_requested" viewer="owner" latestNote="Fix the intro" />,
    )
    expect(screen.getByText('Read the note, edit, submit again.')).toBeInTheDocument()
  })
})
