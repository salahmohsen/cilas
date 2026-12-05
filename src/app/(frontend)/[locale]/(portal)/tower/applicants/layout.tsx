import { notFound } from 'next/navigation'

import { applicantViewer } from '@/forms/applicants'
import { currentReader } from '@/lib/reader'

/**
 * A signed-in reader who reviews no applications gets a real 404: this runs
 * before the loading skeleton streams. A signed-out reader goes on to the
 * page, which sends them to log in with their filters kept.
 */
export default async function Layout({ children }: { children: React.ReactNode }) {
  const user = await currentReader()
  if (user && !applicantViewer(user)) notFound()
  return children
}
