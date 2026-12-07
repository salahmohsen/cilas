import Image from 'next/image'
import type React from 'react'

import { Link } from '@/i18n/navigation'

import styles from './auth-shell.module.css'

/**
 * The page of a sign-in step or a system state (404, error), laid out as
 * laravel.com's 404: a 1:1 split by a hairline from 1024px, the words
 * centered in the start half beside the painted pigeon tower, edge to edge in
 * the end half. It renders inside SiteFrame's <main>. The start side holds
 * one AuthHeading.
 */
export function AuthShell({
  children,
  priority = false,
}: {
  children: React.ReactNode
  /** Only the sign-in page, where the art is in the first view most often. */
  priority?: boolean
}) {
  return (
    <div className="lg:grid lg:min-h-160 lg:grid-cols-2">
      <div className="px-(--pub-content-padding) py-12 lg:flex lg:flex-col lg:items-center lg:justify-center lg:px-(--pub-gutter) lg:py-16">
        <div className="w-full max-w-110">{children}</div>
      </div>
      <aside
        aria-hidden
        className={`${styles.coverPanel} relative hidden overflow-hidden border-s border-pub-rule lg:block`}
      >
        <Image
          alt=""
          className="pub-auth-cover"
          fetchPriority={priority ? 'high' : undefined}
          fill
          loading={priority ? 'eager' : 'lazy'}
          sizes="(min-width: 1024px) 50vw, 0px"
          src="/assets/images/pigeons-tower.jpg"
        />
      </aside>
    </div>
  )
}

/** The page's one <h1>, an optional mono kicker above it, and its lead. */
export function AuthHeading({
  kicker,
  title,
  lead,
  leadRole,
  headingRef,
}: {
  kicker?: string
  title: string
  lead?: React.ReactNode
  /** `status` where the lead changes in place and should be read out. */
  leadRole?: 'status'
  /** Makes the title focusable, for a step that swaps the form out under focus. */
  headingRef?: React.Ref<HTMLHeadingElement>
}) {
  return (
    <div className="mb-10">
      {kicker ? <p className="pub-auth-kicker">{kicker}</p> : null}
      <h1
        className={headingRef ? 'pub-page-title outline-none' : 'pub-page-title'}
        ref={headingRef}
        tabIndex={headingRef ? -1 : undefined}
      >
        {title}
      </h1>
      {lead ? (
        <p className="pub-page-lead mt-4 max-w-xl text-pub-muted" role={leadRole}>
          {lead}
        </p>
      ) : null}
    </div>
  )
}

/** The quiet text link under the form ("Forgot your password?", "Back to sign in"). */
export function AuthLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <p className="mt-8 text-(length:--pub-text-sm)">
      <Link className="pub-action font-medium text-pub-ink" href={href}>
        <span className="hover-underline">{children}</span>
      </Link>
    </p>
  )
}
