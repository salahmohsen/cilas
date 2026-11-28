import { getPayload } from 'payload'

import { requireLocalSeedDatabase } from '../seed/local-database'
import { createSmokeContent } from './smoke-content'

// The seed guard's address is also the Mac's clone, so this runs in CI only.
if (!process.env.CI) throw new Error('E2E fixtures run in CI only')
requireLocalSeedDatabase(process.env.DATABASE_URL)

const { default: config } = await import('../src/payload.config')
const payload = await getPayload({ config })
try {
  await createSmokeContent(payload)
} finally {
  await payload.destroy()
}

process.exit(0)
