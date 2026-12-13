import { cleanup, render, renderHook } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { failureMessage, useSpamCheck } from '@/components/forms/spam-check'
import { TURNSTILE_HEADER } from '@/lib/turnstile'

import { IntlProvider } from '../../../testing/intl.test-utils'
import { mockNetwork } from '../../../testing/msw-browser.test-utils'

const network = mockNetwork()
const submission = { form: 7, submissionData: [{ field: 'name', value: 'Nour' }] }
const dummyToken = 'XXXX.DUMMY.TOKEN.XXXX'
const passingKey = '1x00000000000000000000AA'
const blockingKey = '2x00000000000000000000AB'
const challengeKey = '3x00000000000000000000FF'

const mount = (siteKey = passingKey) => {
  const { result } = renderHook(() => useSpamCheck(siteKey), { wrapper: IntlProvider })
  const view = render(result.current.fields)
  return { spam: result.current, ...view }
}

const recordSubmissions = () => {
  const received: { token: string | null; body: unknown }[] = []
  network.use(
    http.post('/api/form-submissions', async ({ request }) => {
      received.push({ token: request.headers.get(TURNSTILE_HEADER), body: await request.json() })
      return new HttpResponse(null, { status: 201 })
    }),
  )
  return received
}

afterEach(cleanup)

describe('guarded form submission', () => {
  it('sends the answers as JSON', async () => {
    const received: { type: string | null; body: unknown }[] = []
    network.use(
      http.post('/api/form-submissions', async ({ request }) => {
        received.push({ type: request.headers.get('content-type'), body: await request.json() })
        return new HttpResponse(null, { status: 201 })
      }),
    )
    const { spam } = mount()
    expect(await spam.submit(submission)).toEqual({ kind: 'sent' })
    expect(received).toEqual([{ type: 'application/json', body: submission }])
  })

  it('sends the Turnstile token with the answers', async () => {
    const received = recordSubmissions()
    const { spam } = mount()
    expect(await spam.submit(submission)).toEqual({ kind: 'sent' })
    expect(received).toEqual([{ token: dummyToken, body: submission }])
  })

  it('renews the token after a submit, so the next one has its own', async () => {
    const received = recordSubmissions()
    const { spam, container } = mount()
    expect(await spam.submit(submission)).toEqual({ kind: 'sent' })
    expect(container.querySelector('input[name="cf-turnstile-response"]')).toHaveValue('')
    expect(await spam.submit(submission)).toEqual({ kind: 'sent' })
    expect(received.map((r) => r.token)).toEqual([dummyToken, dummyToken])
  })

  it('sends answers and files together under one token', async () => {
    const received: { token: string | null; payload: unknown; file: string | null }[] = []
    network.use(
      http.post('/api/form-submissions/with-files', async ({ request }) => {
        const body = await request.formData()
        received.push({
          token: request.headers.get(TURNSTILE_HEADER),
          payload: JSON.parse(String(body.get('payload'))),
          file: (body.get('file:attachment') as File).name,
        })
        return new HttpResponse(null, { status: 201 })
      }),
    )
    const { spam } = mount()
    const file = new File(['hello'], 'note.txt', { type: 'text/plain' })
    expect(await spam.submit(submission, [['attachment', file]])).toEqual({ kind: 'sent' })
    expect(received).toEqual([{ token: dummyToken, payload: submission, file: 'note.txt' }])
  })

  it('names a failed spam check without sending anything', async () => {
    const { spam } = mount(blockingKey)
    expect(await spam.submit(submission)).toEqual({ kind: 'spam-check-failed' })
  })

  it('names a bot without sending anything', async () => {
    const { spam, container } = mount()
    container.querySelector<HTMLInputElement>('input[name="website"]')!.value = 'bot'
    expect(await spam.submit(submission)).toEqual({ kind: 'bot' })
  })

  it('names a network failure', async () => {
    network.use(http.post('/api/form-submissions', () => HttpResponse.error()))
    const { spam } = mount()
    expect(await spam.submit(submission)).toEqual({ kind: 'network' })
  })

  it('passes on the server’s reason for a refusal', async () => {
    network.use(
      http.post('/api/form-submissions', () =>
        HttpResponse.json({ errors: [{ message: 'This course is closed.' }] }, { status: 400 }),
      ),
    )
    const { spam } = mount()
    expect(await spam.submit(submission)).toEqual({
      kind: 'refused',
      error: 'This course is closed.',
    })
  })

  it('names a refusal without a reason', async () => {
    network.use(
      http.post('/api/form-submissions', () => new HttpResponse('Bad gateway', { status: 502 })),
    )
    const { spam } = mount()
    expect(await spam.submit(submission)).toEqual({ kind: 'refused', error: null })
  })
})

describe('the widget in a form', () => {
  function Form({ siteKey }: { siteKey?: string }) {
    const spam = useSpamCheck(siteKey)
    return (
      <div data-testid="grid" style={{ display: 'grid', gap: '24px' }}>
        <div style={{ height: '100px' }} />
        {spam.fields}
        <div style={{ height: '100px' }} />
      </div>
    )
  }
  const inGrid = (siteKey = passingKey) =>
    render(<Form siteKey={siteKey} />, { wrapper: IntlProvider })

  it('takes no row and no gap while Cloudflare needs nothing from the visitor', async () => {
    const view = inGrid()
    const grid = view.getByTestId('grid')
    await vi.waitFor(
      () =>
        expect(view.container.querySelector('input[name="cf-turnstile-response"]')).toHaveValue(
          dummyToken,
        ),
      { timeout: 15_000 },
    )
    expect(grid.querySelector('.spam-check-widget')).not.toHaveAttribute('data-challenge')
    expect(grid.getBoundingClientRect().height).toBe(100 + 24 + 100)
  })

  it('comes into the form when Cloudflare asks the visitor to click', async () => {
    const view = inGrid(challengeKey)
    await vi.waitFor(
      () =>
        expect(view.container.querySelector('.spam-check-widget')).toHaveAttribute(
          'data-challenge',
        ),
      { timeout: 15_000 },
    )
    expect(view.getByTestId('grid').getBoundingClientRect().height).toBeGreaterThan(100 + 24 + 100)
  })
})

describe('failure messages', () => {
  const t = (key: string) => `<${key}>`

  it.each([
    [{ kind: 'spam-check-failed' } as const, '<spamCheckFailed>'],
    [{ kind: 'network' } as const, '<failed>'],
    [{ kind: 'refused', error: null } as const, '<serverFailed>'],
    [{ kind: 'refused', error: 'This course is closed.' } as const, 'This course is closed.'],
  ])('shows %j as %s', (result, message) => {
    expect(failureMessage(result, t)).toBe(message)
  })
})
