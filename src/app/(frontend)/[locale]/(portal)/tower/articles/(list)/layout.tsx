import { listGate } from '@/portal/lists/list-page'

/**
 * Checks the reader before the loading skeleton streams, so a reader with no
 * list of articles gets a real 404. The page shows the skeleton meanwhile.
 */
export default async function Layout({ children }: { children: React.ReactNode }) {
  await listGate('articles')
  return children
}
