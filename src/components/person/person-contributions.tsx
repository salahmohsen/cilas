'use client'

import { useEffect, useState, type ReactNode } from 'react'

import type { ContributionKind } from '@/lib/person-profile'

export type ContributionSection = {
  kind: ContributionKind
  /** The section's anchor, which "On this page" links to. */
  id: string
  label: string
  /** The number of rows, in the page's digits. */
  count: string
  /** "Show all 14", when the section holds more rows than it shows at first. */
  showAll?: string
  rows: ReactNode
}

/**
 * A person's work, one section a kind. With two kinds or more, a tab bar
 * (laravel.com/blog's) shows them all or one kind; every row stays in the
 * HTML either way, so the page is whole without JavaScript and to a crawler.
 * Following an "On this page" link to a section a tab hides shows them all.
 */
export function PersonContributions({
  sections,
  labels,
}: {
  sections: ContributionSection[]
  labels: { all: string; total: string; group: string }
}) {
  const [active, setActive] = useState<ContributionKind | 'all'>('all')
  const [expanded, setExpanded] = useState<ReadonlySet<ContributionKind>>(new Set())

  useEffect(() => {
    const reveal = () => {
      const section = sections.find((s) => `#${s.id}` === window.location.hash)
      if (!section) return
      setActive((current) => (current === 'all' || current === section.kind ? current : 'all'))
      requestAnimationFrame(() => document.getElementById(section.id)?.scrollIntoView())
    }
    window.addEventListener('hashchange', reveal)
    return () => window.removeEventListener('hashchange', reveal)
  }, [sections])

  const choose = (next: ContributionKind | 'all') => {
    setActive(next)
    // The next "On this page" link must change the hash, so drop the current one.
    if (window.location.hash) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search)
    }
  }

  const tab = (kind: ContributionKind | 'all', label: string, count: string) => (
    <button aria-pressed={active === kind} key={kind} onClick={() => choose(kind)} type="button">
      {label}
      <span className="pub-person-tab-count">{count}</span>
    </button>
  )

  return (
    <div className="pub-person-works">
      {sections.length > 1 ? (
        <div className="pub-study-bar pub-article-bar border-y border-pub-rule">
          <div aria-label={labels.group} className="pub-article-tabs" role="group">
            {tab('all', labels.all, labels.total)}
            {sections.map((s) => tab(s.kind, s.label, s.count))}
          </div>
        </div>
      ) : null}
      {sections.map((s) => (
        <section
          aria-labelledby={`${s.id}-heading`}
          className="pub-person-section"
          data-expanded={expanded.has(s.kind) ? '' : undefined}
          hidden={active !== 'all' && active !== s.kind}
          id={s.id}
          key={s.kind}
        >
          <h2 className="pub-course-h2" id={`${s.id}-heading`}>
            {s.label}
          </h2>
          {s.rows}
          {s.showAll && !expanded.has(s.kind) ? (
            <button
              className="pub-person-more"
              onClick={() => setExpanded((open) => new Set(open).add(s.kind))}
              type="button"
            >
              {s.showAll}
            </button>
          ) : null}
        </section>
      ))}
    </div>
  )
}
