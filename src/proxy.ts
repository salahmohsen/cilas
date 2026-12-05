import { hasLocale } from 'next-intl'
import createMiddleware from 'next-intl/middleware'
import { NextResponse, type NextRequest } from 'next/server'
import { PORTAL_PATH } from '@/lib/portal-path'

import { clientEnv } from './env.client'
import { routing } from './i18n/routing'
import { relayRequest } from './lib/analytics/hosts'
import { PEOPLE_LIST_SEGMENTS } from './lib/people-pages'
import { applicantsTarget, SIGN_IN_TARGET_HEADER } from './portal/applicants/sign-in-target'

const intl = createMiddleware(routing)
const intlForLocalizedPath = createMiddleware({ ...routing, localeCookie: false })

/**
 * Discovery for Claude and ChatGPT: the two documents live at the site's root
 * (RFC 8414, RFC 9728) and Payload serves them under /api. This is what the
 * OAuth plugin's own middleware does; its other rewrite (a bare-host POST)
 * stays off, because the address an admin pastes is /api/mcp. Clients may also
 * ask for the resource document under the server's path.
 */
const PRM_FOR_MCP = '/.well-known/oauth-protected-resource/api/mcp'
const WELL_KNOWN_OAUTH = /^\/\.well-known\/oauth-(authorization-server|protected-resource)$/

/** Old Weebly pages (`/x.html`) and uploads, handled by the legacy catch-all. */
const LEGACY = /\.html$|^\/uploads\//

/**
 * The pages that show `community` work to a signed-in reader: home and Open
 * for registration (what is open), the articles, a person's page, and a
 * course with its application. A static page next to a `[slug]` route is not
 * a slug, so it keeps its cached page: the Bridge under /study, and the
 * people lists (`PEOPLE_LIST_SEGMENTS`) under /people.
 */
const SIGNED_IN = new RegExp(
  '^/(en|ar)((?:' +
    [
      '/articles(?:/[^/]+)?',
      `/people/(?!(?:${PEOPLE_LIST_SEGMENTS.join('|')})(?:/|$))[^/]+`,
      '/apply',
      '/study/(?!bridge(?:/|$))[^/]+(?:/apply)?',
    ].join('|') +
    ')?)/?$',
)

/** Payload's login cookie (no `cookiePrefix` is set). */
const SESSION_COOKIE = 'payload-token'

/** The visitor's saved site language, else the default. */
const savedLocale = (request: NextRequest) => {
  const saved = request.cookies.get('NEXT_LOCALE')?.value
  return routing.locales.find((l) => l === saved) ?? routing.defaultLocale
}

/** The site's login page, in the visitor's language. */
const loginFor = (request: NextRequest) => {
  const url = request.nextUrl.clone()
  url.pathname = `/${savedLocale(request)}/login`
  // Payload's own `redirect` names the admin page to return to; without one, My spaces.
  url.search = ''
  url.searchParams.set(
    'next',
    request.nextUrl.searchParams.get('redirect') ?? `/${savedLocale(request)}${PORTAL_PATH}`,
  )
  return url
}

/**
 * Adds the site language to every public path (ADR 0006). Legacy paths
 * have dots, which the language redirect would skip, so they are rewritten
 * under the visitor's language for the catch-all route to look up.
 */
export default function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl
  const relay = relayRequest(
    pathname + search,
    request.headers,
    clientEnv.NEXT_PUBLIC_POSTHOG_KEY,
    process.env.NEXT_PUBLIC_POSTHOG_HOST,
  )
  if (relay) return NextResponse.rewrite(relay.url, { request: { headers: relay.headers } })
  if (pathname === PRM_FOR_MCP) {
    const url = request.nextUrl.clone()
    url.pathname = '/api/.well-known/oauth-protected-resource'
    return NextResponse.rewrite(url)
  }
  if (WELL_KNOWN_OAUTH.test(pathname)) {
    const url = request.nextUrl.clone()
    url.pathname = `/api${pathname}`
    return NextResponse.rewrite(url)
  }
  // next.config.ts turns Next's trailing-slash redirect off (PostHog needs
  // that); this keeps it for the site's pages: /en/about/ is /en/about.
  if (pathname.length > 1 && pathname.endsWith('/')) {
    // WARNING: not request.nextUrl.clone(); NextURL writes the slash back and the redirect loops.
    const url = new URL(request.url)
    url.pathname = pathname.replace(/\/+$/, '')
    return NextResponse.redirect(url, 308)
  }
  // One login screen for the site and the admin panel.
  if (pathname === '/admin/login') return NextResponse.redirect(loginFor(request))
  // And one reset flow: Payload's own pages are sent to the site's, in the
  // visitor's language. The reset email still links to /admin/reset/<token>.
  if (pathname === '/admin/forgot' || pathname === '/admin/forgot-password') {
    return NextResponse.redirect(new URL(`/${savedLocale(request)}/forgot`, request.url))
  }
  const reset = /^\/admin\/reset\/([^/]+)\/?$/.exec(pathname)
  if (reset) {
    return NextResponse.redirect(new URL(`/${savedLocale(request)}/reset/${reset[1]}`, request.url))
  }
  if (LEGACY.test(pathname)) {
    const url = request.nextUrl.clone()
    url.pathname = `/${savedLocale(request)}${pathname}`
    return NextResponse.rewrite(url)
  }
  // A signed-in reader gets the uncached pages, which also show `community`
  // work; everyone else keeps the cached ones. A stale cookie just renders
  // as anonymous there.
  const page = SIGNED_IN.exec(pathname)
  if (page && request.cookies.has(SESSION_COOKIE)) {
    const url = request.nextUrl.clone()
    url.pathname = `/${page[1]}/signed-in${page[2]}`
    return NextResponse.rewrite(url)
  }
  // The portal layout's sign-in redirect needs the address it was asked for. Only this
  // proxy may name it, so a header from the browser is dropped.
  request.headers.delete(SIGN_IN_TARGET_HEADER)
  const target = applicantsTarget(pathname, request.nextUrl.searchParams)
  if (target) request.headers.set(SIGN_IN_TARGET_HEADER, target)
  return hasLocale(routing.locales, pathname.split('/')[1])
    ? intlForLocalizedPath(request)
    : intl(request)
}

export const config = {
  // Everything except Payload (/admin, /api), Next internals and static files
  // (the web app manifest included: it is not under a locale); `.html` pages
  // and `/uploads/...` are let through for the legacy lookup, the analytics
  // relay to forward it, and the admin's login, forgot and reset pages to
  // send them to the site's own.
  matcher: [
    '/((?!api|admin|relay-k3|_next|_vercel|.*\\.(?:ico|png|jpe?g|gif|svg|webp|avif|css|js|map|txt|xml|json|webmanifest|woff2?|pdf)$).*)',
    '/relay-k3/:path*',
    '/uploads/:path*',
    '/.well-known/oauth-authorization-server',
    '/.well-known/oauth-protected-resource',
    '/.well-known/oauth-protected-resource/api/mcp',
    '/admin/login',
    '/admin/forgot',
    '/admin/forgot-password',
    '/admin/reset/:token',
  ],
}
