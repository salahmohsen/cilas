import { NextRequest } from 'next/server'
import { describe, expect, it } from 'vitest'

import { SIGN_IN_TARGET_HEADER } from '@/portal/applicants/sign-in-target'
import proxy from '@/proxy'

const passed = (path: string, headers?: Record<string, string>) =>
  proxy(new NextRequest(new URL(path, 'http://localhost:3000'), { headers })).headers.get(
    `x-middleware-request-${SIGN_IN_TARGET_HEADER}`,
  )

describe('proxy: the address a portal sign-in returns to', () => {
  it('passes a shared applicant link on, with its own parameters only', () => {
    expect(passed('/en/tower/applicants?application=4&choice=course%3A7&x=1')).toBe(
      '/en/tower/applicants?application=4&choice=course%3A7',
    )
  })

  it('drops a header the browser sent', () => {
    const forged = { [SIGN_IN_TARGET_HEADER]: '/en/tower/applicants?application=9' }
    expect(passed('/en/tower/courses', forged)).toBeNull()
    expect(passed('/en/tower/applicants', forged)).toBe('/en/tower/applicants')
  })
})
