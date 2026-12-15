import { http, passthrough } from 'msw'

import { env } from '@/env'

import { isLocalUrl } from './local-env'
import { payloadTelemetry } from './msw.test-utils'

const localOrigin = (name: string, url: string) => {
  if (!isLocalUrl(url)) {
    throw new Error(`Refusing to pass requests through to ${name} at "${url}": it is not local.`)
  }
  return new URL(url).origin
}

const storageOrigin = localOrigin('storage', env.R2_ENDPOINT)
const searchOrigin = localOrigin(
  'Typesense',
  `${env.TYPESENSE_PROTOCOL}://${env.TYPESENSE_HOST}:${env.TYPESENSE_PORT}`,
)

/** Space photos go to the private bucket, so this is where a test refuses an upload. */
export const privateStorageUrl = `${storageOrigin}/${env.R2_PRIVATE_BUCKET}/*`

export const localServices = [
  http.all(`${storageOrigin}/*`, () => passthrough()),
  http.all(`${searchOrigin}/*`, () => passthrough()),
  payloadTelemetry,
]
