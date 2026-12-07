import { fireEvent, screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import { ForgotForm, type ForgotMessages } from '@/components/login/forgot-form'
import { LoginForm, type LoginMessages } from '@/components/login/login-form'
import { ResetForm, type ResetMessages } from '@/components/login/reset-form'

import { messagesOf, renderWithIntl } from '../../../testing/intl.test-utils'
import { mockNetwork } from '../../../testing/msw-node.test-utils'

const en = messagesOf.en

mockNetwork(http.post('/api/users/reset-password', () => new HttpResponse(null, { status: 403 })))

const headings = () => screen.getAllByRole('heading', { level: 1 })

describe('auth pages', () => {
  it('give the sign-in step one h1 and keep the controls the login helpers find', () => {
    renderWithIntl(
      <LoginForm
        googleEnabled
        googleError={false}
        messages={en.Login as unknown as LoginMessages}
        next="/en/tower"
      />,
    )
    expect(headings()).toHaveLength(1)
    expect(headings()[0]).toHaveTextContent(en.Login.title)
    expect(screen.getByRole('textbox', { name: /^Email$/ })).toBeVisible()
    expect(screen.getByLabelText('Password', { exact: true })).toBeVisible()
    expect(screen.getByRole('button', { name: /^Sign in$/ })).toBeVisible()
  })

  it('give the forgot step one h1', () => {
    renderWithIntl(<ForgotForm messages={en.Forgot as unknown as ForgotMessages} />)
    expect(headings()).toHaveLength(1)
    expect(headings()[0]).toHaveTextContent(en.Forgot.title)
  })

  it('tie a forgot error to the email field', () => {
    renderWithIntl(<ForgotForm messages={en.Forgot as unknown as ForgotMessages} />)
    const field = screen.getByRole('textbox', { name: /^Email$/ })
    expect(field).not.toHaveAttribute('aria-invalid')
    fireEvent.change(field, { target: { value: 'nope' } })
    fireEvent.click(screen.getByRole('button', { name: en.Forgot.submit }))
    expect(field).toHaveAttribute('aria-invalid', 'true')
    expect(field).toHaveAccessibleDescription(en.Forgot.invalidEmail)
  })

  it('turn a spent reset link into an expired heading, an alert and a way to a new link', async () => {
    renderWithIntl(
      <ResetForm locale="en" messages={en.Reset as unknown as ResetMessages} token="spent" />,
    )
    expect(headings()[0]).toHaveTextContent(en.Reset.title)
    for (const label of [en.Reset.password, en.Reset.confirm]) {
      fireEvent.change(screen.getByLabelText(label, { exact: true }), {
        target: { value: 'long enough' },
      })
    }
    fireEvent.click(screen.getByRole('button', { name: en.Reset.submit }))

    expect(await screen.findByRole('alert')).toHaveTextContent(en.Reset.invalid)
    expect(headings()).toHaveLength(1)
    expect(headings()[0]).toHaveTextContent(en.Reset.expiredTitle)
    expect(headings()[0]).toHaveFocus()
    expect(screen.getByRole('link', { name: en.Reset.requestNew })).toHaveAttribute(
      'href',
      expect.stringMatching(/\/forgot$/),
    )
  })
})
