import { hasRole, isAdminUser, isFellowUser } from '@/access'
import type { User } from '@/payload-types'

import type { ReviewerRole } from './types'

/** The highest role of an account: an admin over a fellow, over a student, over a member. */
export const reviewerRoleOf = (account: Pick<User, 'roles'>): ReviewerRole | null => {
  if (isAdminUser(account)) return 'admin'
  if (isFellowUser(account)) return 'fellow'
  if (hasRole(account, 'non_degree_seeking')) return 'student'
  return hasRole(account, 'member') ? 'member' : null
}
