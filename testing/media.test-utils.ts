import type {} from '@vitest/browser-playwright'
import { MotionGlobalConfig } from 'motion/react'
import { cdp, page, server } from 'vitest/browser'

const defaults: Record<string, string> = { 'prefers-reduced-motion': 'reduce' }

export const emulateMedia = (features: Record<string, string>) => {
  const media = { ...defaults, ...features }
  MotionGlobalConfig.skipAnimations = media['prefers-reduced-motion'] === 'reduce'
  return cdp().send('Emulation.setEmulatedMedia', {
    features: Object.entries(media).map(([name, value]) => ({ name, value })),
  })
}

export const resetMedia = async () => {
  const { width, height } = server.config.browser.viewport
  await page.viewport(width, height)
  await emulateMedia({})
}
