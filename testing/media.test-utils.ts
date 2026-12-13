import type {} from '@vitest/browser-playwright'
import { MotionGlobalConfig } from 'motion/react'
import { cdp, page, server } from 'vitest/browser'

const defaults: Record<string, string> = { 'prefers-reduced-motion': 'reduce' }

const afterMediaChangesReported = () =>
  new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))

/**
 * Emulates media features for the whole page, and resolves once their change
 * events have reached the page's listeners. The emulation itself answers
 * before the page reports the change, so a component mounted right after it
 * could read the old value: Motion's `useReducedMotion` keeps the value it
 * reads at mount.
 */
export const emulateMedia = async (features: Record<string, string>) => {
  const media = { ...defaults, ...features }
  MotionGlobalConfig.skipAnimations = media['prefers-reduced-motion'] === 'reduce'
  await cdp().send('Emulation.setEmulatedMedia', {
    features: Object.entries(media).map(([name, value]) => ({ name, value })),
  })
  await afterMediaChangesReported()
}

export const resetMedia = async () => {
  const { width, height } = server.config.browser.viewport
  await page.viewport(width, height)
  await emulateMedia({})
}
