import { describe, expect, it } from 'vitest'

import { requestOrigin } from './origin'

const reached = (headers: Record<string, string>) =>
  requestOrigin({ headers: new Headers(headers), url: 'http://internal.example.test/api' })

describe('requestOrigin', () => {
  it('takes the forwarded proto and host', () => {
    expect(
      reached({ 'x-forwarded-proto': 'https', 'x-forwarded-host': 'portal.example.test' }),
    ).toBe('https://portal.example.test')
  })

  it('takes the first value of a list that a chain of proxies appended', () => {
    expect(
      reached({
        'x-forwarded-proto': 'https , http',
        'x-forwarded-host': 'portal.example.test , internal.example.test',
      }),
    ).toBe('https://portal.example.test')
  })

  it('takes the request URL when a forwarded header is missing', () => {
    expect(reached({ 'x-forwarded-proto': 'https' })).toBe('http://internal.example.test')
  })
})
