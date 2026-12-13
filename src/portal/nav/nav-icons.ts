import {
  BookOpen,
  CalendarDays,
  FileText,
  House,
  Inbox,
  UserCheck,
  UserRound,
  type LucideIcon,
} from 'lucide-react'

import type { PortalNavIcon } from './portal-nav'

export const NAV_ICONS: Record<PortalNavIcon, LucideIcon> = {
  home: House,
  inbox: Inbox,
  calendar: CalendarDays,
  profile: UserRound,
  articles: FileText,
  courses: BookOpen,
  applicants: UserCheck,
}
