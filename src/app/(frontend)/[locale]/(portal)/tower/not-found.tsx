import { NotFoundPage } from '@/components/not-found-page'

/** A missing page inside the portal: its own frame, no public drawing. */
export default function NotFound() {
  return <NotFoundPage variant="portal" />
}
