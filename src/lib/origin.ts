import { env } from '@/env'

/** The origin of the site's configured address. */
export const siteOrigin = () => new URL(env.NEXT_PUBLIC_SERVER_URL).origin

/**
 * The origin the request reached the server on: the proxy's `x-forwarded-proto`
 * and `x-forwarded-host` when both exist, else the request URL's. The site is
 * reached on more than one host (redirected old domains, the tailnet name).
 */
export const requestOrigin = (req: { headers: Headers; url?: string }) => {
  const proto = req.headers.get('x-forwarded-proto')
  const host = req.headers.get('x-forwarded-host')
  const url = proto && host ? `${proto}://${host}` : (req.url ?? '')
  return URL.canParse(url) ? new URL(url).origin : null
}
