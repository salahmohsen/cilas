import { getPayload } from 'payload'

import { requireLocalSeedDatabase } from '../seed/local-database'
import { createSmokeContent } from './smoke-content'
import { courseSlug } from './smoke.fixture'

// The seed guard's address is also the Mac's clone, so this runs in CI only.
if (!process.env.CI) throw new Error('E2E fixtures run in CI only')
requireLocalSeedDatabase(process.env.DATABASE_URL)

const { default: config } = await import('../src/payload.config')
const payload = await getPayload({ config })
try {
  await createSmokeContent(payload)
  // The calendar feed spec reads a public meeting. The feed is cached by the
  // server, so the row must exist before the build.
  const { docs } = await payload.find({
    collection: 'courses',
    where: { slug: { equals: courseSlug } },
    depth: 0,
  })
  await payload.create({
    collection: 'sessions',
    data: {
      course: docs[0]!.id,
      title: 'Smoke session',
      meetings: [{ date: '2031-03-11', start_time: '10:00', end_time: '12:00' }],
    },
  })
} finally {
  await payload.destroy()
}

process.exit(0)
