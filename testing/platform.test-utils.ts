import type {} from '@vitest/browser-playwright'
import { cdp } from 'vitest/browser'

const ownAgent = navigator.userAgent

/** The browser reports `platform` to the page, as a visitor's own browser would. */
export const emulatePlatform = (platform: 'macOS' | 'Linux') =>
  cdp().send('Emulation.setUserAgentOverride', {
    userAgent: ownAgent,
    userAgentMetadata: {
      platform,
      platformVersion: '',
      architecture: '',
      model: '',
      mobile: false,
    },
  })

export const resetPlatform = () => cdp().send('Emulation.setUserAgentOverride', { userAgent: '' })
