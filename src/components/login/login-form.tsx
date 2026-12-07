'use client'

import { useId, useState, type FormEvent } from 'react'

import { Button } from '@/components/arc/button/button'
import { GoogleLogo } from '@/components/arc/lib/google-logo'
import { Input } from '@/components/arc/input/input'
import { PasswordField } from '@/components/arc/password-field/password-field'
import { AuthHeading, AuthLink } from '@/components/login/auth-shell'
import { track } from '@/lib/analytics/track'

export type LoginMessages = {
  title: string
  intro: string
  google: string
  or: string
  email: string
  password: string
  submit: string
  forgot: string
  wrong: string
  googleRefused: string
  failed: string
  showPassword: string
  hidePassword: string
}

/**
 * The sign-in step inside AuthShell: the page's heading, Google first, then
 * email and password. Both end in Payload's own cookie. The page
 * reloads on success, so src/proxy.ts sees the cookie and serves the
 * signed-in pages.
 */
export function LoginForm({
  next,
  googleEnabled,
  googleError,
  messages: m,
}: {
  /** A path on this site, already checked by the page. */
  next: string
  googleEnabled: boolean
  googleError: boolean
  messages: LoginMessages
}) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState<null | 'google' | 'password'>(null)
  const [error, setError] = useState(googleError ? m.googleRefused : '')
  const errorId = useId()
  const errorProps = {
    'aria-describedby': error ? errorId : undefined,
    'aria-invalid': Boolean(error) || undefined,
  }

  function continueWithGoogle() {
    setBusy('google')
    // Google hands `state` back to the callback, which returns there. An API
    // route that redirects off-site, so a full navigation, not the router.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`/api/users/oauth/google?state=${encodeURIComponent(next)}`)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy('password')
    setError('')
    try {
      const res = await fetch('/api/users/login', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      if (res.ok) {
        track('login', { method: 'password' })
        window.location.assign(next)
        return
      }
      setError(res.status === 401 ? m.wrong : m.failed)
    } catch {
      setError(m.failed)
    }
    setBusy(null)
  }

  return (
    <>
      <AuthHeading lead={m.intro} title={m.title} />
      <div className="pub-auth-form">
        {googleEnabled && (
          <>
            <Button
              className="w-full"
              loading={busy === 'google'}
              onClick={continueWithGoogle}
              type="button"
              variant="secondary"
            >
              <GoogleLogo />
              {m.google}
            </Button>
            <div className="pub-auth-divider">{m.or}</div>
          </>
        )}

        <form className="grid gap-4" noValidate onSubmit={submit}>
          <Input
            {...errorProps}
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
          <PasswordField
            {...errorProps}
            autoComplete="current-password"
            label={m.password}
            messages={{ showPassword: m.showPassword, hidePassword: m.hidePassword }}
            onChange={(e) => setPassword(e.target.value)}
            value={password}
          />
          {error && (
            <p className="text-sm text-(--danger)" id={errorId} role="alert">
              {error}
            </p>
          )}
          <Button className="w-full" loading={busy === 'password'} type="submit">
            {m.submit}
          </Button>
        </form>
      </div>
      <AuthLink href="/forgot">{m.forgot}</AuthLink>
    </>
  )
}
