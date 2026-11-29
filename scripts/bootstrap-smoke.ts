import { postgresAdapter } from '@payloadcms/db-postgres'
import { getPayload } from 'payload'

import { up as createPrivateSearchTables } from '../src/migrations/20261028_120000_private_search'
import { createSmokeContent } from './smoke-content'

const database = 'postgres://cilas:dev@localhost:55440/cilas_ci'
if (process.env.DATABASE_URL !== database) {
  throw new Error('Smoke fixtures require the disposable cilas_ci database on localhost:55440')
}

const { default: config } = await import('../src/payload.config')
const resolved = await config
resolved.db = {
  ...postgresAdapter({ pool: { connectionString: database }, push: true }),
  allowIDOnCreate: false,
  name: 'postgres',
}
const payload = await getPayload({ config: resolved })

try {
  await createPrivateSearchTables({ db: payload.db.drizzle } as Parameters<
    typeof createPrivateSearchTables
  >[0])
  await createSmokeContent(payload)
} finally {
  await payload.destroy()
}

process.exit(0)
