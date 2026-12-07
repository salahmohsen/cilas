'use client'

import { useId, useState, type FormEvent } from 'react'

import { Button } from '@/components/arc/button/button'
import { Input } from '@/components/arc/input/input'
import { AuthHeading, AuthLink } from '@/components/login/auth-shell'
import { isEmail, requestResetLink } from '@/lib/password-reset'

export type ForgotMessages = {
  title: string
  intro: string
  email: string
  submit: string
  invalidEmail: string
  failed: string
  sentTitle: string
  /** Has an `{email}` slot. */
  sentBody: string
  back: string
}

/**
 * Step one of a password reset, inside AuthShell: the email, then a plain
 * "check your email" state that says the same thing whether or not the
 * address has an account. The heading and lead change in place; the lead is
 * a status, so the change is read out.
 */
export function ForgotForm({ messages: m }: { messages: ForgotMessages }) {
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sentTo, setSentTo] = useState<string | null>(null)
  const errorId = useId()

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    if (!isEmail(email)) {
      setError(m.invalidEmail)
      return
    }
    setBusy(true)
    setError('')
    const result = await requestResetLink(email)
    if (result === 'sent') setSentTo(email.trim())
    else setError(m.failed)
    setBusy(false)
  }

  return (
    <>
      <AuthHeading
        lead={sentTo ? m.sentBody.replace('{email}', sentTo) : m.intro}
        leadRole="status"
        title={sentTo ? m.sentTitle : m.title}
      />
      {sentTo ? null : (
        <form className="pub-auth-form" noValidate onSubmit={submit}>
          <Input
            aria-describedby={error ? errorId : undefined}
            aria-invalid={Boolean(error) || undefined}
            autoCapitalize="none"
            autoComplete="email"
            dir="ltr"
            inputMode="email"
            label={m.email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@example.com"
            spellCheck={false}
            type="email"
            value={email}
          />
          {error && (
            <p className="text-sm text-(--danger)" id={errorId} role="alert">
              {error}
            </p>
          )}
          <Button className="w-full" loading={busy} type="submit">
            {m.submit}
          </Button>
        </form>
      )}
      <AuthLink href="/login">{m.back}</AuthLink>
    </>
  )
}
