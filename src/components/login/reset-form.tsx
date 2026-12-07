'use client'

import { CircleAlert } from 'lucide-react'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { PORTAL_PATH } from '@/lib/portal-path'

import { Button } from '@/components/arc/button/button'
import { PasswordField } from '@/components/arc/password-field/password-field'
import { AuthHeading, AuthLink } from '@/components/login/auth-shell'
import { PubChevron } from '@/components/pub-chevron'
import { Link } from '@/i18n/navigation'
import { passwordProblem, saveNewPassword } from '@/lib/password-reset'

export type ResetMessages = {
  title: string
  /** The heading once the link turns out to be spent. */
  expiredTitle: string
  intro: string
  password: string
  confirm: string
  submit: string
  tooShort: string
  mismatch: string
  invalid: string
  failed: string
  requestNew: string
  showPassword: string
  hidePassword: string
  back: string
}

/**
 * Step two: the page the reset email links to, inside AuthShell. Payload has
 * no way to check a token without spending it, so a spent link shows only on
 * submit: the heading changes and an alert offers a new link. Payload signs
 * the account in when the password is saved, so the page then goes to My spaces, as the sign-in
 * page does when it has no `next`.
 */
export function ResetForm({
  token,
  locale,
  messages: m,
}: {
  token: string
  locale: string
  messages: ResetMessages
}) {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [expired, setExpired] = useState(false)
  const errorId = useId()
  const expiredHeadingRef = useRef<HTMLHeadingElement>(null)
  const errorProps = {
    'aria-describedby': error ? errorId : undefined,
    'aria-invalid': Boolean(error) || undefined,
  }

  useEffect(() => {
    if (expired) expiredHeadingRef.current?.focus()
  }, [expired])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const problem = passwordProblem(password, confirm)
    if (problem) {
      setError(m[problem])
      return
    }
    setBusy(true)
    setError('')
    const result = await saveNewPassword(token, password)
    if (result === 'saved') {
      window.location.assign(`/${locale}${PORTAL_PATH}`)
      return
    }
    if (result === 'invalid') setExpired(true)
    else setError(m.failed)
    setBusy(false)
  }

  const messages = { showPassword: m.showPassword, hidePassword: m.hidePassword }

  if (expired) {
    return (
      <>
        <AuthHeading headingRef={expiredHeadingRef} title={m.expiredTitle} />
        <p className="pub-auth-alert" role="alert">
          <CircleAlert aria-hidden size={16} strokeWidth={1.75} />
          {m.invalid}
        </p>
        <Link className="pub-button mt-8" data-size="lg" href="/forgot">
          {m.requestNew}
          <PubChevron />
        </Link>
        <AuthLink href="/login">{m.back}</AuthLink>
      </>
    )
  }

  return (
    <>
      <AuthHeading lead={m.intro} title={m.title} />
      <form className="pub-auth-form" noValidate onSubmit={submit}>
        <PasswordField
          {...errorProps}
          autoComplete="new-password"
          label={m.password}
          messages={messages}
          onChange={(e) => setPassword(e.target.value)}
          value={password}
        />
        <PasswordField
          {...errorProps}
          autoComplete="new-password"
          label={m.confirm}
          messages={messages}
          onChange={(e) => setConfirm(e.target.value)}
          value={confirm}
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
      <AuthLink href="/login">{m.back}</AuthLink>
    </>
  )
}
