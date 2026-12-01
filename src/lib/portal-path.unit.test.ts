import { describe, expect, it } from 'vitest'

import { PORTAL_LEGACY_PATH, PORTAL_PATH, portalRedirects } from './portal-path'

describe('portal path', () => {
  it('is /tower, and the old path is /spaces', () => {
    expect(PORTAL_PATH).toBe('/tower')
    expect(PORTAL_LEGACY_PATH).toBe('/spaces')
  })

  it('redirects the old page and its children for good, with the language kept', () => {
    expect(portalRedirects(['en', 'ar'])).toEqual([
      {
        source: '/:locale(en|ar)/spaces/:path*',
        destination: '/:locale/tower/:path*',
        permanent: true,
      },
      { source: '/spaces/:path*', destination: '/tower/:path*', permanent: true },
    ])
  })
})
