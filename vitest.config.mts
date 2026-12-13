import { config as readDotenv } from 'dotenv'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tsconfigPaths from 'vite-tsconfig-paths'
import { playwright } from '@vitest/browser-playwright'

import { testEnv } from './testing/local-env'

const ignored = ['**/node_modules/**', '.next/**']
const browserTests = ['**/*.browser.test.{ts,tsx}']
// WARNING: touch emulation sets `(pointer: coarse)` and `(hover: none)` for the whole page, so touch tests get their own browser.
const touchTests = ['**/*.touch.browser.test.{ts,tsx}']
const dotenv: Record<string, string> = {}
readDotenv({ processEnv: dotenv })
const browserEnv = {
  ...Object.fromEntries(
    Object.entries({ ...dotenv, ...process.env }).filter(([name]) =>
      name.startsWith('NEXT_PUBLIC_'),
    ),
  ),
  // WARNING: no Turnstile here; Cloudflare's network widget can take focus as it fails. spam-check.browser.test passes its own keys.
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: '',
  NEXT_PUBLIC_TYPESENSE_API_KEY: 'browser-test-search-only-key',
}

export default defineConfig({
  plugins: [tsconfigPaths(), react()],
  test: {
    hookTimeout: 120_000,
    testTimeout: 120_000,
    unstubGlobals: true,
    unstubEnvs: true,
    env: testEnv(),
    execArgv: ['--no-experimental-webstorage'],
    server: {
      deps: {
        inline: ['payload-theme', 'payload-oauth2', 'next-intl'],
      },
    },
    projects: [
      {
        extends: true,
        resolve: {
          alias: { 'server-only': 'next/dist/compiled/server-only/empty.js' },
        },
        test: {
          name: 'node',
          setupFiles: ['./vitest.setup.ts'],
          environment: 'node',
          include: ['**/*.{int,unit}.test.{ts,tsx}'],
          exclude: ignored,
        },
      },
      {
        extends: true,
        test: {
          name: 'dom',
          setupFiles: ['./vitest.setup.ts'],
          environment: 'jsdom',
          include: ['**/*.dom.test.{ts,tsx}'],
          exclude: ignored,
        },
      },
      {
        extends: true,
        define: { 'process.env': JSON.stringify({ ...browserEnv, NODE_ENV: 'test' }) },
        optimizeDeps: { entries: browserTests, force: true },
        publicDir: 'node_modules/msw/lib',
        test: {
          name: 'browser',
          include: browserTests,
          exclude: [...ignored, ...touchTests],
          setupFiles: ['./vitest.browser.setup.ts'],
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            instances: [{ browser: 'chromium', viewport: { width: 1280, height: 800 } }],
          },
        },
      },
      {
        extends: true,
        define: { 'process.env': JSON.stringify({ ...browserEnv, NODE_ENV: 'test' }) },
        optimizeDeps: { entries: touchTests, force: true },
        publicDir: 'node_modules/msw/lib',
        test: {
          name: 'touch',
          include: touchTests,
          exclude: ignored,
          setupFiles: ['./vitest.browser.setup.ts'],
          browser: {
            enabled: true,
            headless: true,
            provider: playwright({ contextOptions: { hasTouch: true } }),
            instances: [{ browser: 'chromium', viewport: { width: 390, height: 844 } }],
          },
        },
      },
    ],
  },
})
