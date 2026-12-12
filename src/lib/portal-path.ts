/**
 * Where the portal pages live: `/{locale}/tower/...`. The one source for the path; callers add the
 * locale. The `spaces` collection, its API and the cron route keep their names. The old
 * `/spaces/...` URL redirects here (`PORTAL_LEGACY_PATH`, in `next.config.ts`).
 */
export const PORTAL_PATH = '/tower'

/** Where the Payload dashboard lives: its own root layout, so portal links use a full load. */
export const ADMIN_PATH = '/admin'

/** The path before the move. Old emails, notification rows and bookmarks still hold it. */
export const PORTAL_LEGACY_PATH = '/spaces'

/**
 * `redirects` rules for `next.config.ts`: the old portal URL goes to the new one for good (308),
 * with the language and the query string kept.
 */
export const portalRedirects = (locales: readonly string[]) => [
  {
    source: `/:locale(${locales.join('|')})${PORTAL_LEGACY_PATH}/:path*`,
    destination: `/:locale${PORTAL_PATH}/:path*`,
    permanent: true,
  },
  { source: `${PORTAL_LEGACY_PATH}/:path*`, destination: `${PORTAL_PATH}/:path*`, permanent: true },
]
