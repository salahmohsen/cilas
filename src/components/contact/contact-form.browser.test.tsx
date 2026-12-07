import { cleanup, screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'

import { ContactForm } from '@/components/contact/contact-form'

import { renderWithIntl } from '../../../testing/intl.test-utils'
import { mockNetwork } from '../../../testing/msw-browser.test-utils'

const network = mockNetwork()

afterEach(cleanup)

const send = () => userEvent.click(screen.getByRole('button', { name: 'Send message' }))

describe('the contact form', () => {
  it('says once how many fields need attention, and leaves each error to its field', async () => {
    renderWithIntl(<ContactForm email={null} formId={3} topics={['Courses', 'Other']} />)
    await send()

    expect(await screen.findByRole('status')).toHaveTextContent('3 fields need attention')
    expect(screen.queryAllByRole('alert')).toEqual([])

    const name = screen.getByRole('textbox', { name: 'Name' })
    expect(name).toHaveFocus()
    for (const [field, error] of [
      [name, 'Enter your name'],
      [screen.getByRole('textbox', { name: 'Email' }), 'Enter your email address'],
      [screen.getByRole('textbox', { name: 'Message' }), 'Write your message'],
    ] as const) {
      expect(field).toHaveAttribute('aria-invalid', 'true')
      await waitFor(() => expect(field).toHaveAccessibleDescription(expect.stringContaining(error)))
    }
  })

  it('counts in Arabic-Indic digits on the Arabic page', async () => {
    renderWithIntl(<ContactForm email={null} formId={3} topics={['مقررات']} />, { locale: 'ar' })
    await userEvent.click(screen.getByRole('button', { name: 'أرسل الرسالة' }))
    expect(await screen.findByRole('status')).toHaveTextContent('٣ حقول تحتاج إلى مراجعة')
  })

  it('still alerts when the server refuses the message', async () => {
    network.use(
      http.post('/api/form-submissions', () => new HttpResponse('Bad gateway', { status: 502 })),
    )
    renderWithIntl(<ContactForm email={null} formId={3} topics={['Courses']} />)
    await userEvent.fill(screen.getByRole('textbox', { name: 'Name' }), 'Nour Adel')
    await userEvent.fill(screen.getByRole('textbox', { name: 'Email' }), 'nour@example.com')
    await userEvent.fill(
      screen.getByRole('textbox', { name: 'Message' }),
      'When does the next Bridge year start?',
    )
    await send()

    expect(await screen.findByRole('alert', {}, { timeout: 15_000 })).toHaveTextContent(
      'Our server couldn’t take your message.',
    )
    expect(screen.getByRole('status')).toHaveTextContent('')
  })
})
