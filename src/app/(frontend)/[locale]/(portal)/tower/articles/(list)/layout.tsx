import { ListGround } from '@/portal/lists/list-page'

/**
 * Checks the reader before the loading skeleton streams, so a reader with no
 * list of articles gets a real 404, and lays the page and its skeleton on the ground.
 */
export default function Layout({ children }: { children: React.ReactNode }) {
  return <ListGround collection="articles">{children}</ListGround>
}
