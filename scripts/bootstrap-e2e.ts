import { getPayload } from 'payload'

import { createSmokeContent } from './smoke-content'
import { courseSlug } from './smoke.fixture'

const database = 'postgres://cilas:dev@localhost:5433/cilas_ci'
if (process.env.DATABASE_URL !== database) {
  throw new Error('E2E fixtures require the disposable cilas_ci database on localhost:5433')
}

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
