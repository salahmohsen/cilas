import { isCommonAssetRequest, type RequestHandler } from 'msw'
import { setupServer, type SetupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, expect } from 'vitest'

import { isLocalUrl } from './local-env'
import { payloadTelemetry } from './msw.test-utils'

type Network = { server: SetupServer; scopes: RequestHandler[][] }

declare global {
  var testNetwork: Network | undefined
}

/**
 * Whether a request with no handler may go out. It must be local, and under
 * `mockNetwork` (`strict`) also a script, style or other asset.
 */
export const mayPassUnhandled = (request: Request, strict: boolean) =>
  isLocalUrl(request.url) && (!strict || isCommonAssetRequest(request))

/**
 * For the runner's setup file: the one MSW server of a test file. A request to
 * a host that is not local is refused and fails the test, even when the code
 * caught the error. Local services answer as usual.
 */
export const refuseOutsideRequests = () => {
  const network: Network = { server: setupServer(payloadTelemetry), scopes: [] }
  globalThis.testNetwork = network
  const missed: string[] = []
  const expectNoneMissed = () =>
    expect(missed.splice(0), 'No MSW handler for these requests').toEqual([])
  beforeAll(() =>
    network.server.listen({
      onUnhandledRequest(request, print) {
        if (mayPassUnhandled(request, network.scopes.length > 0)) return
        missed.push(`${request.method} ${request.url}`)
        print.error()
      },
    }),
  )
  afterEach(() => {
    network.server.resetHandlers(...(network.scopes.at(-1) ?? [payloadTelemetry]))
    expectNoneMissed()
  })
  afterAll(() => {
    network.server.close()
    expectNoneMissed()
  })
}

/**
 * Adds `handlers` for the file or the `describe` that calls it. There, every
 * request needs a handler, a local one too.
 */
export const mockNetwork = (...handlers: RequestHandler[]) => {
  const network = globalThis.testNetwork
  if (!network) throw new Error('mockNetwork needs refuseOutsideRequests in the setup file')
  beforeAll(() => {
    const scope = [...handlers, ...(network.scopes.at(-1) ?? [payloadTelemetry])]
    network.scopes.push(scope)
    network.server.resetHandlers(...scope)
  })
  afterAll(() => {
    network.scopes.pop()
    network.server.resetHandlers(...(network.scopes.at(-1) ?? [payloadTelemetry]))
  })
  return network.server
}
