import { REST_DELETE, REST_GET, REST_PATCH, REST_POST } from '@payloadcms/next/routes'

import config from '../src/payload.config'

const handlers = {
  DELETE: REST_DELETE(config),
  GET: REST_GET(config),
  PATCH: REST_PATCH(config),
  POST: REST_POST(config),
}

/**
 * Calls Payload's REST handler in process, as the app's `/api/[...slug]` route
 * does: the same handler, config and storage adapter, with no server.
 */
export const rest = (
  method: keyof typeof handlers,
  path: string,
  {
    token,
    body,
    json,
    headers,
    baseUrl = 'http://localhost:3000',
  }: {
    token?: string
    body?: FormData
    json?: unknown
    headers?: Record<string, string>
    baseUrl?: string
  } = {},
) =>
  handlers[method](
    new Request(`${baseUrl}/api/${path}`, {
      method,
      body: json === undefined ? body : JSON.stringify(json),
      headers: {
        ...(token ? { Authorization: `JWT ${token}` } : {}),
        ...(json === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...headers,
      },
    }),
    { params: Promise.resolve({ slug: path.split('?')[0].split('/') }) },
  )
