import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach } from 'vitest'

import { emulateMedia, resetMedia } from './testing/media.test-utils'

beforeEach(async () => {
  await emulateMedia({})
})

afterEach(async () => {
  cleanup()
  await resetMedia()
})
