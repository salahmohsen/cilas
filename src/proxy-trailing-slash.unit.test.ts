import { NextRequest } from 'next/server'
import { describe, expect, it, vi } from 'vitest'

import proxy from '@/proxy'

vi.hoisted(() => vi.stubEnv('NEXT_PUBLIC_POSTHOG_KEY', 'phc_test'))

const visit = (path: string) => proxy(new NextRequest(new URL(path, 'http://localhost:3000')))

describe('proxy: a trailing slash', () => {
  it.each([
    ['/en/', '/en'],
    ['/ar/', '/ar'],
    ['/en/courses/', '/en/courses'],
    ['/en/tower/inbox/', '/en/tower/inbox'],
    ['/en/?x=1', '/en?x=1'],
  ])('redirects %s once, to %s', (from, to) => {
    const response = visit(from)
    expect(response.status).toBe(308)
    expect(response.headers.get('location')).toBe(`http://localhost:3000${to}`)
  })

  it('does not redirect PostHog event addresses, which end in a slash', () => {
    const response = visit('/relay-k3/e/')
    expect(response.headers.get('location')).toBeNull()
    expect(response.headers.get('x-middleware-rewrite')).toBe('https://eu.i.posthog.com/e/')
  })
})
