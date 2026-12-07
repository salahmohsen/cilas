import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { NextIntlClientProvider } from 'next-intl'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { NewsletterForm } from '@/components/newsletter-form'
import { setSender } from '@/lib/analytics/track'
import messages from '../../messages/en.json'

import { mockNetwork } from '../../testing/msw-browser.test-utils'

const posted: unknown[] = []
let refuse = false
mockNetwork(
  http.post('/api/newsletter', async ({ request }) => {
    posted.push(await request.json())
    return refuse ? HttpResponse.json({ error: 'no' }, { status: 400 }) : HttpResponse.json({})
  }),
)

const captured: { event: string; properties?: Record<string, unknown> }[] = []
beforeEach(() => {
  setSender((event, properties) => captured.push({ event, properties }))
})
afterEach(() => {
  cleanup()
  setSender(null)
  posted.length = 0
  captured.length = 0
  refuse = false
})

const draw = (variant: 'band' | 'rail', source: 'footer' | 'article') =>
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <NewsletterForm source={source} variant={variant} />
    </NextIntlClientProvider>,
  )
const enter = (value: string) =>
  fireEvent.change(screen.getByRole('textbox'), { target: { value } })
const subscribe = () => fireEvent.click(screen.getByRole('button', { name: /^Subscribe/ }))

describe('newsletter form', () => {
  it('stacks the rail variant, with Subscribe beside a chevron', () => {
    const { container } = draw('rail', 'article')
    expect(container.querySelector('form')).toHaveAttribute('data-variant', 'rail')
    expect(
      screen.getByRole('button', { name: 'Subscribe' }).querySelector('.pub-chevron'),
    ).not.toBeNull()
    expect(screen.getByRole('textbox')).toHaveAttribute('dir', 'ltr')
  })

  it('catches an invalid address and sends nothing', () => {
    draw('rail', 'article')
    enter('nobody@')
    subscribe()
    expect(screen.getByText("That email doesn't look right")).toBeInTheDocument()
    expect(screen.getByRole('textbox')).toHaveAttribute('aria-invalid', 'true')
    expect(posted).toEqual([])
  })

  it('subscribes from the article, counts it as the article, and confirms', async () => {
    draw('rail', 'article')
    enter(' reader@example.com ')
    subscribe()
    await waitFor(() => expect(screen.getByText("You're on the list.")).toBeInTheDocument())
    expect(posted).toEqual([{ email: 'reader@example.com' }])
    expect(captured).toEqual([{ event: 'newsletter_subscribed', properties: { place: 'article' } }])
    expect(screen.getByRole('button', { name: 'Subscribed' })).toHaveAttribute(
      'aria-disabled',
      'true',
    )
  })

  it('counts the footer band as the footer', async () => {
    draw('band', 'footer')
    enter('reader@example.com')
    subscribe()
    await waitFor(() =>
      expect(captured).toEqual([
        { event: 'newsletter_subscribed', properties: { place: 'footer' } },
      ]),
    )
  })

  it('says so when the list refuses', async () => {
    refuse = true
    draw('rail', 'article')
    enter('reader@example.com')
    subscribe()
    await waitFor(() =>
      expect(
        screen.getByText("We couldn't subscribe you. Try again in a moment"),
      ).toBeInTheDocument(),
    )
    expect(captured).toEqual([])
  })
})
