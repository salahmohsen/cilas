import { env } from '@/env'

/** The origin of the site's configured address. */
export const siteOrigin = () => new URL(env.NEXT_PUBLIC_SERVER_URL).origin

/**
 * The origin the request reached the server on: the proxy's `x-forwarded-proto`
 * and `x-forwarded-host` when both exist, else the request URL's. A chain of
 * proxies may append to each header; the first value counts. The site is
 * reached on more than one host (redirected old domains, the tailnet name).
 */
export const requestOrigin = (req: { headers: Headers; url?: string }) => {
  const forwarded = (name: string) => req.headers.get(name)?.split(',')[0].trim()
  const proto = forwarded('x-forwarded-proto')
  const host = forwarded('x-forwarded-host')
  const url = proto && host ? `${proto}://${host}` : (req.url ?? '')
  return URL.canParse(url) ? new URL(url).origin : null
}

/**
 * Whether a request came from this site's own pages. Payload takes the session
 * cookie from any origin on a custom endpoint, so a write endpoint checks that
 * a page of another site did not send it.
 */
export const isOwnOrigin = (req: { headers: Headers; url?: string }) => {
  const origin = req.headers.get('origin')
  return Boolean(origin) && (origin === siteOrigin() || origin === requestOrigin(req))
}
