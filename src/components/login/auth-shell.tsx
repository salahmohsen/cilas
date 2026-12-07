import Image from 'next/image'
import type React from 'react'

import { Link } from '@/i18n/navigation'

/**
 * The page of a sign-in step or a system state (404, error), laid out as
 * laravel.com's 404: a 1:1 split by a hairline, the words on the start side
 * and the studio drawing on the end side from 1024px. It renders inside
 * SiteFrame's <main>. The start side holds one AuthHeading.
 */
export function AuthShell({
  children,
  priority = false,
}: {
  children: React.ReactNode
  /** Only the sign-in page, where the drawing is in the first view most often. */
  priority?: boolean
}) {
  return (
    <div className="lg:grid lg:min-h-site-frame lg:grid-cols-2">
      <div className="px-(--pub-content-padding) py-12 lg:px-(--pub-gutter) lg:py-16">
        {children}
      </div>
      {/* Transparent cell: the drawing blends with the page ground (public-theme.css). */}
      <aside
        aria-hidden
        className="hidden border-s border-pub-rule p-10 lg:grid lg:place-items-center"
      >
        <Image
          alt=""
          className="pub-auth-art"
          height={825}
          fetchPriority={priority ? 'high' : undefined}
          loading={priority ? 'eager' : 'lazy'}
          sizes="(min-width: 1024px) 560px, 100vw"
          src="/assets/images/bridge-studio-drawing.webp"
          width={1200}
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
}: {
  kicker?: string
  title: string
  lead?: React.ReactNode
  /** `status` where the lead changes in place and should be read out. */
  leadRole?: 'status'
}) {
  return (
    <div className="mb-10">
      {kicker ? <p className="pub-auth-kicker">{kicker}</p> : null}
      <h1 className="pub-page-title">{title}</h1>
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
