'use client'

import { Check } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useId, useState, type SubmitEvent } from 'react'

import { PubChevron } from '@/components/pub-chevron'
import type { AnalyticsEvents } from '@/lib/analytics/events'
import { subscribeToNewsletter } from '@/lib/newsletter-subscribe'
import { isEmail } from '@/lib/password-reset'

type Place = AnalyticsEvents['newsletter_subscribed']['place']

/**
 * The signup form, once: the footer's wide band (`band`: field and button side
 * by side from 640px) and the article rail's compact block (`rail`: stacked,
 * full width, Subscribe with a chevron). An empty or malformed address is
 * caught here; a refusal from the list says so under the form.
 */
export function NewsletterForm({
  source,
  variant,
}: {
  /** Where the form sits, for the signup count. */
  source: Extract<Place, 'footer' | 'article'>
  variant: 'band' | 'rail'
}) {
  const t = useTranslations('Footer')
  const signup = useTranslations('NewsletterSignup')
  const id = useId()
  const [email, setEmail] = useState('')
  const [state, setState] = useState<'idle' | 'sending' | 'done'>('idle')
  const [error, setError] = useState<string | null>(null)

  const problem = (value: string) =>
    !value.trim() ? t('newsletter.empty') : isEmail(value) ? null : t('newsletter.invalid')

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (state !== 'idle') return
    const found = problem(email)
    setError(found)
    if (found) return
    setState('sending')
    try {
      await subscribeToNewsletter(email.trim(), source)
      setState('done')
    } catch {
      setState('idle')
      setError(t('newsletter.failed'))
    }
  }

  return (
    <form
      className="pub-newsletter-form flex w-full flex-col gap-3"
      data-variant={variant}
      noValidate
      onSubmit={submit}
    >
      <div className={`flex flex-col gap-3 ${variant === 'band' ? 'sm:flex-row' : ''}`}>
        <label className="sr-only" htmlFor={`${id}-email`}>
          {signup('emailLabel')}
        </label>
        {/* An email address reads left to right in any language. */}
        <input
          aria-describedby={`${id}-status`}
          aria-invalid={error ? true : undefined}
          autoComplete="email"
          className="pub-newsletter-input"
          dir="ltr"
          id={`${id}-email`}
          inputMode="email"
          onChange={(event) => {
            setEmail(event.target.value)
            if (error) setError(problem(event.target.value))
          }}
          placeholder={t('newsletter.placeholder')}
          readOnly={state !== 'idle'}
          type="email"
          value={email}
        />
        <button
          aria-disabled={state === 'done' || undefined}
          className="pub-newsletter-submit"
          disabled={state === 'sending'}
          type="submit"
        >
          {state === 'done' ? (
            <>
              <Check aria-hidden size={15} strokeWidth={2.25} />
              {t('newsletter.subscribed')}
            </>
          ) : (
            <>
              {t('newsletter.subscribe')}
              {variant === 'rail' ? <PubChevron /> : null}
            </>
          )}
        </button>
      </div>
      <p
        aria-live="polite"
        className={`min-h-5 text-(length:--pub-text-sm)/5 ${error ? 'text-(--danger)' : 'text-pub-muted'}`}
        id={`${id}-status`}
      >
        {state === 'done' ? t('newsletter.done') : error}
      </p>
    </form>
  )
}
