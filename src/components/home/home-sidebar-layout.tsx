import type { ReactNode } from 'react'

import { HomeSectionNav, type HomeSectionLink } from '@/components/home/home-section-nav'
import { PubChevron } from '@/components/pub-chevron'
import { Link } from '@/i18n/navigation'

/**
 * laravel.com's split below the top fold: "On this page" in a 213px column
 * from 1280px, the sections beside it. The column holds only the sections
 * the page shows, and with none of them there is no split at all.
 */
export function HomeSidebarLayout({
  navLabel,
  sections,
  children,
}: {
  navLabel: string
  sections: HomeSectionLink[]
  children: ReactNode
}) {
  if (!sections.length) return null
  return (
    <div className="home-split border-t border-pub-rule">
      <div className="border-pub-rule max-xl:hidden xl:border-e xl:px-(--pub-gutter) xl:py-20">
        <HomeSectionNav label={navLabel} links={sections} />
      </div>
      <div className="home-split-main min-w-0">{children}</div>
    </div>
  )
}

/**
 * One section beside "On this page": a two-tone heading (its point in the
 * ink, the rest muted), an optional "See all" link at the end of its row,
 * then the content 48px below.
 */
export function HomeSection({
  id,
  lead,
  rest,
  action,
  children,
}: {
  id: string
  lead: string
  rest: string
  action?: { label: string; href: string }
  children: ReactNode
}) {
  return (
    <section
      aria-labelledby={`${id}-title`}
      className="flex flex-col gap-12 border-t border-pub-rule px-(--pub-content-padding) py-16 lg:px-(--pub-gutter) lg:py-20"
      id={id}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
        <h2
          className="max-w-3xl font-sans text-(length:--pub-text-xl)/[1.3] font-medium text-pretty text-pub-ink sm:text-(length:--pub-text-2xl)/[1.3]"
          id={`${id}-title`}
        >
          <span>{lead}</span> <span className="text-pub-secondary">{rest}</span>
        </h2>
        {action ? (
          <Link
            className="pub-action flex h-6 shrink-0 items-center gap-1 text-(length:--pub-text-sm) leading-none font-medium text-pub-ink"
            href={action.href}
          >
            <span className="hover-underline">{action.label}</span>
            <PubChevron className="text-pub-secondary" />
          </Link>
        ) : null}
      </div>
      {children}
    </section>
  )
}
