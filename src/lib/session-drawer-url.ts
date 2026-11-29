/**
 * The session drawer's place in the URL: the open session is the `open`
 * search param, so Back closes it and a link opens it. (`session` already
 * filters a space's feed to a session's posts.) `edit` says the drawer is on
 * the session's form, so Back and Forward bring back what was on screen.
 * Server pages build links with it; the client drawer host reads it.
 */
export const SESSION_PARAM = 'open'
export const SESSION_EDIT_PARAM = 'edit'

const withParams = (href: string, change: (params: URLSearchParams) => void) => {
  const url = new URL(href, 'http://local')
  change(url.searchParams)
  return `${url.pathname}${url.search}${url.hash}`
}

/** `href` (a path with or without a query) with the session drawer open on `id`'s view, or on its form. */
export const sessionDrawerHref = (href: string, id: string, { edit = false } = {}) =>
  withParams(href, (params) => {
    params.set(SESSION_PARAM, id)
    if (edit) params.set(SESSION_EDIT_PARAM, '1')
    else params.delete(SESSION_EDIT_PARAM)
  })

/** `href` with the session drawer closed. */
export const sessionDrawerClosedHref = (href: string) =>
  withParams(href, (params) => {
    params.delete(SESSION_PARAM)
    params.delete(SESSION_EDIT_PARAM)
  })
