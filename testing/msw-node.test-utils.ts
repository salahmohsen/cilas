import type { RequestHandler } from 'msw'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, expect } from 'vitest'

import { isLocalUrl } from './local-env'
import { failOnUnhandledRequests, payloadTelemetry } from './msw.test-utils'

let mocked = false

export const mockNetwork = (...handlers: RequestHandler[]) => {
  mocked = true
  const server = setupServer(...handlers)
  beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
  failOnUnhandledRequests(server)
  afterAll(() => server.close())
  return server
}

/**
 * For the runner's setup file: in a test file that never calls `mockNetwork`,
 * a request to a host that is not local is refused and fails the test, even
 * when the code caught the error. Local services answer as usual.
 */
export const refuseOutsideRequests = () => {
  const server = setupServer(payloadTelemetry)
  const refused: string[] = []
  const expectNoneRefused = () =>
    expect(refused.splice(0), 'Requests to outside hosts: answer them with mockNetwork').toEqual([])
  beforeAll(() => {
    if (mocked) return
    server.listen({
      onUnhandledRequest(request, print) {
        if (isLocalUrl(request.url)) return
        refused.push(`${request.method} ${request.url}`)
        print.error()
      },
    })
  })
  afterEach(expectNoneRefused)
  afterAll(() => {
    server.close()
    expectNoneRefused()
  })
}
