import { describe, expect, it } from 'vitest'

import { mayPassUnhandled } from './msw-node.test-utils'

describe.each([false, true])('an unhandled request (strict: %s)', (strict) => {
  it.each([
    'https://outside.invalid/data.json',
    'https://outside.invalid/script.js',
    'https://outside.invalid/api',
  ])('is refused outside the machine: %s', (url) => {
    expect(mayPassUnhandled(new Request(url), strict)).toBe(false)
  })

  it('passes for a local asset', () => {
    expect(mayPassUnhandled(new Request('http://localhost:3000/script.js'), strict)).toBe(true)
  })

  it('passes for any other local address only outside mockNetwork', () => {
    expect(mayPassUnhandled(new Request('http://127.0.0.1:19002/bucket'), strict)).toBe(!strict)
  })
})
