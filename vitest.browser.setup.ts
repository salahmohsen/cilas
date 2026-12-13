import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach } from 'vitest'

import { emulateMedia, resetMedia } from './testing/media.test-utils'
import { parkPointer } from './testing/pointer.test-utils'

beforeEach(async () => {
  await parkPointer()
  await emulateMedia({})
})

afterEach(async () => {
  cleanup()
  await resetMedia()
})
